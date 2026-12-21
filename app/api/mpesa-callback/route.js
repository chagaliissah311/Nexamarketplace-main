import { NextResponse } from "next/server";
import { reserveTicketTierInventory, runPaymentTransaction } from "@/modules/payments";
import { v4 as uuidv4 } from "uuid";
import logger from "@/lib/logger";
import { invalidateCacheTag } from '@/lib/cache';
import { checkRateLimit } from "@/lib/redisRateLimiter";
import { validateJsonRequest } from "@/lib/requestValidation";
import { handleVotePaymentSuccess, handleVotePaymentFailure } from "@/modules/voting/index.js";
import { verifyStkPayment } from "@/lib/mpesaStkQuery";
import {
  verifyMpesaToken,
  extractClientIp,
  validateCallbackTimestamp,
  isMpesaIpAllowed,
  getMpesaCallbackConfigIssue,
} from "@/lib/mpesaSecurity";
import {
  generateIdempotencyKey,
  isCallbackProcessed,
  markCallbackProcessed,
  validateCallbackData
} from "@/lib/mpesaIdempotency";
import { createAuditLog } from "@/modules/administration";
import { settleMpesaContribution } from "@/lib/mpesaContributionSettlement";
import { createPurchaseEntitlements } from "@/modules/entertainment/index.js";
import { queueOrderFulfillment } from "@/modules/orders";
import { getOrderItemIssuedQuantity } from "@/modules/orders/group-bundle.js";
import { getSellerNetAmount, recordOrderEarnings } from "@/modules/earnings";
import { reconcileMpesaServiceBookingCallback } from "@/modules/service-bookings";
import { recordUnmatchedMpesaPayment, settleMpesaStayPayment } from "@/modules/stays/index.js";
import {
  createLatePaymentRefundRequest,
  createTicketCommissionsForPaidOrders,
  isCancelledTicketOrder,
  lockTicketOrderEvents,
} from "@/modules/ambassadors/index.js";

const log = logger.child({ route: "/api/mpesa-callback" });

export const dynamic = "force-dynamic";

async function verifyCallbackSecurity(request, rawBody, signature) {
  const clientIp = extractClientIp(request);

  if (!isMpesaIpAllowed(clientIp)) {
    log.warn({ clientIp }, "Rejected M-Pesa callback from unauthorized IP");
    return { allowed: false, reason: "IP not allowed" };
  }

  return { allowed: true, clientIp };
}

async function generateUniqueInvoiceCode(year, tx) {
  for (let attempt = 0; attempt < 3; attempt++) {
    const random = uuidv4().slice(0, 8).toUpperCase();
    const candidate = `INV-${year}-${random}`;
    const existing = await tx.order.findFirst({ where: { invoiceCode: candidate }, select: { id: true } });
    if (!existing) return candidate;
  }
  return `INV-${year}-${uuidv4().slice(0, 12).toUpperCase()}`;
}

async function processOrderCallback(tx, checkoutId, callbackAmount, isSuccess, receipt, phone, now) {
  const matchedOrders = await tx.order.findMany({
    where: { checkoutRequestId: checkoutId },
    include: {
      orderItems: {
        include: {
          bundles: true,
          product: { include: { event: { select: { id: true, status: true } } } },
        },
      },
      store: { select: { userId: true } },
      refunds: true,
    },
    orderBy: { createdAt: "asc" },
  });

  if (matchedOrders.length === 0) {
    return { handled: false };
  }

  const eventStatuses = await lockTicketOrderEvents(tx, matchedOrders);
  const orderIds = matchedOrders.map((order) => order.id);
  const claim = await tx.order.updateMany({
    where: { id: { in: orderIds }, mpesaCallbackProcessedAt: null },
    data: { mpesaCallbackProcessedAt: now },
  });
  if (claim.count !== matchedOrders.length) {
    log.warn({ checkoutId, event: "idempotency_skip" }, "Duplicate callback — already processed");
    return { handled: false, alreadyProcessed: true };
  }

  if (isSuccess) {
    const expectedAmount = matchedOrders.reduce((sum, order) => sum + Number(order.total || 0), 0);
    const receivedAmount = callbackAmount == null ? null : Number(callbackAmount);
    const amountMismatch = receivedAmount != null &&
      (!Number.isFinite(receivedAmount) || Math.abs(receivedAmount - expectedAmount) > 0.01);

    if (amountMismatch) {
      await tx.order.updateMany({
        where: { id: { in: matchedOrders.map((o) => o.id) } },
        data: {
          status: "REQUIRES_REVIEW",
          mpesaAmountMismatch: callbackAmount ? Number(callbackAmount) : null,
          mpesaReceipt: receipt ? String(receipt) : undefined,
          mpesaPhone: phone ? String(phone) : undefined,
          mpesaCallbackProcessedAt: now,
          generatedAt: now,
        },
      });
      log.warn({ checkoutId, orderId: matchedOrders[0].id }, "FRAUD DETECTION: amount mismatch - order flagged");
      return { handled: true, flaggedForReview: true };
    }

    const cancelledOrders = matchedOrders.filter((order) => isCancelledTicketOrder(order, eventStatuses));
    for (const order of cancelledOrders) {
      await tx.order.update({
        where: { id: order.id },
        data: {
          isPaid: true,
          status: "REQUIRES_REVIEW",
          mpesaReceipt: receipt ? String(receipt) : undefined,
          mpesaPhone: phone ? String(phone) : undefined,
          mpesaCallbackProcessedAt: now,
          generatedAt: now,
          paymentExpiresAt: null,
        },
      });
      await createLatePaymentRefundRequest(tx, order);
    }

    const payableOrders = matchedOrders.filter((order) => !isCancelledTicketOrder(order, eventStatuses));
    if (!payableOrders.length) return { handled: true, lateCancelledOrderIds: cancelledOrders.map((order) => order.id) };
    const targetOrder = payableOrders[0];
    if (["EXPIRED", "REQUIRES_REVIEW"].includes(targetOrder.status)) {
      await tx.order.updateMany({
        where: { id: { in: payableOrders.map((order) => order.id) } },
        data: {
          mpesaReceipt: receipt ? String(receipt) : undefined,
          mpesaPhone: phone ? String(phone) : undefined,
          mpesaCallbackProcessedAt: now,
          generatedAt: now,
        },
      });
      return { handled: true, lateCancelledOrderIds: cancelledOrders.map((order) => order.id) };
    }

    // Lock inventory in a stable order so simultaneous callbacks cannot oversell.
    const quantities = new Map();
    for (const order of payableOrders) {
      for (const item of order.orderItems) {
        quantities.set(item.productId, (quantities.get(item.productId) || 0) + getOrderItemIssuedQuantity(item));
      }
    }
    let capacityExceeded = false;
    for (const productId of [...quantities.keys()].sort()) {
      const rows = await tx.$queryRaw`
        SELECT "ticketsSold", "maxCapacity" FROM "Product"
        WHERE "id" = ${productId} FOR UPDATE
      `;
      const state = rows[0];
      if (state?.maxCapacity != null && Number(state.maxCapacity) > 0 &&
          Number(state.ticketsSold || 0) + quantities.get(productId) > Number(state.maxCapacity)) {
        capacityExceeded = true;
      }
    }
    const bundleOrders = payableOrders.map((order) => ({
      ...order,
      orderItems: order.orderItems.filter((item) => item.bundles?.length),
    })).filter((order) => order.orderItems.length);
    if (!capacityExceeded && bundleOrders.length && !await reserveTicketTierInventory(tx, bundleOrders)) {
      capacityExceeded = true;
    }
    if (capacityExceeded) {
      await tx.order.updateMany({
        where: { id: { in: payableOrders.map((order) => order.id) } },
        data: {
          status: "REQUIRES_REVIEW",
          mpesaReceipt: receipt ? String(receipt) : undefined,
          mpesaPhone: phone ? String(phone) : undefined,
        },
      });
      return { handled: true, flaggedForReview: true, reason: "capacity_exceeded" };
    }

    for (const order of payableOrders) {
      const bundleIds = order.orderItems.flatMap((item) => (item.bundles || []).map((bundle) => bundle.id));
      if (bundleIds.length) await tx.orderBundle.updateMany({ where: { id: { in: bundleIds }, status: "PENDING" }, data: { status: "PAID" } });
    }

    const year = now.getFullYear();
    for (const order of payableOrders) {
      const invoiceCode = await generateUniqueInvoiceCode(year, tx);
      const counter = await tx.$queryRaw`
        INSERT INTO invoice_counters ("id", "last_number", "updated_at")
        VALUES (1, 1, NOW())
        ON CONFLICT ("id") DO UPDATE SET "last_number" = invoice_counters."last_number" + 1, "updated_at" = NOW()
        RETURNING "last_number" AS "invoiceNumber"
      `;
      const row = Array.isArray(counter) ? counter[0] : counter;
      const invoiceNumber = row?.invoiceNumber ?? row?.last_number ?? matchedOrders.length;
      let nextStatus = order.status;
      if (order.status === "ORDER_PLACED") nextStatus = "CONFIRMED";
      else if (order.status === "BOOKING_REQUESTED") nextStatus = "VIEWING_SCHEDULED";
      else if (order.status === "VIEWING_SCHEDULED") nextStatus = "CONFIRMED";

      await tx.order.update({
        where: { id: order.id },
        data: {
          status: nextStatus,
          isPaid: true,
          paymentMethod: "MPESA",
          mpesaReceipt: receipt ? String(receipt) : undefined,
          mpesaPhone: phone ? String(phone) : undefined,
          invoiceCode,
          invoiceNumber,
          generatedAt: now,
          paymentExpiresAt: null,
          mpesaCallbackProcessedAt: now,
        },
      });
    }

    for (const order of payableOrders) {
      if (order.store?.userId) {
        await tx.vendorBalance.upsert({
          where: { userId: order.store.userId },
          create: { userId: order.store.userId, balance: getSellerNetAmount(order), heldAmount: 0 },
          update: { balance: { increment: getSellerNetAmount(order) } },
        });
        await recordOrderEarnings(tx, order);
      }
      for (const item of order.orderItems) {
        await tx.product.update({
          where: { id: item.productId },
          data: { ticketsSold: { increment: getOrderItemIssuedQuantity(item) } },
        });
      }
    }

    await createTicketCommissionsForPaidOrders(tx, payableOrders.map((order) => order.id), now);

    const confirmedOrders = await tx.order.findMany({
      where: { id: { in: payableOrders.map((order) => order.id) } },
      include: { orderItems: { include: { bundles: true, product: true } } },
    });
    for (const order of confirmedOrders) {
      for (const item of order.orderItems) {
        if (!item.product) continue;
        await createPurchaseEntitlements({ userId: order.userId, orderId: order.id, product: item.product, quantity: item.quantity, ticketTierId: item.ticketTierId, attendeeData: item.attendeeData, bundles: item.bundles, capacityReserved: Boolean(item.bundles?.length), db: tx, sendEmail: false });
      }
    }
  } else {
    await tx.order.updateMany({
      where: { id: { in: matchedOrders.map((o) => o.id) } },
      data: { status: "CANCELLED", mpesaCallbackProcessedAt: now },
    });
  }

  return { handled: true, orderIds: payableOrders.map((order) => order.id) };
}

async function processCallback(callbackData, resultCode, { verifyWithProvider = false } = {}) {
  const { MerchantRequestID, CheckoutRequestID } = callbackData;
  const checkoutId = CheckoutRequestID || MerchantRequestID;
  const isSuccess = String(resultCode) === "0";

  const validation = validateCallbackData(callbackData);
  if (!validation.valid) {
    log.error({ errors: validation.errors }, 'Invalid callback data');
    throw new Error(`Validation failed: ${validation.errors.join(', ')}`);
  }

  const idempotencyKey = generateIdempotencyKey(callbackData);
  const alreadyProcessed = await isCallbackProcessed(idempotencyKey);
  if (alreadyProcessed) {
    log.warn({ checkoutId, idempotencyKey }, 'Duplicate callback — already processed via idempotency key');
    return { handled: false, alreadyProcessed: true, idempotencyKey };
  }

  if (verifyWithProvider) {
    if (!isSuccess) return { handled: false, ignoredUnsignedFailure: true };
    const verification = await verifyStkPayment(checkoutId);
    if (!verification.verified) {
      throw new Error("M-Pesa STK query did not confirm callback payment");
    }
  }

  const items = callbackData.CallbackMetadata?.Item || [];
  const receipt = items.find((i) => i.Name === "MpesaReceiptNumber")?.Value;
  const phone = items.find((i) => i.Name === "PhoneNumber")?.Value;
  const callbackAmount = items.find((i) => i.Name === "Amount")?.Value;

  const stayResult = await settleMpesaStayPayment(checkoutId, resultCode, {
    verifyPayment: verifyStkPayment,
  });
  if (stayResult) {
    await markCallbackProcessed(idempotencyKey, { type: "stay-booking", checkoutId, result: stayResult });
    return { ...stayResult, handled: "stay-booking", alreadyProcessed: stayResult.alreadyProcessed || false, idempotencyKey };
  }

  const serviceBookingResult = await reconcileMpesaServiceBookingCallback(checkoutId, resultCode, { amount: callbackAmount, receipt, phone });
  if (serviceBookingResult) {
    await markCallbackProcessed(idempotencyKey, { type: "service-booking", checkoutId, result: serviceBookingResult });
    return { ...serviceBookingResult, alreadyProcessed: false, idempotencyKey };
  }

  if (isSuccess) {
    try {
      const voteResult = await handleVotePaymentSuccess({
        checkoutRequestId: checkoutId,
        mpesaReceipt: receipt,
        callbackAmount,
        callbackPhone: phone,
      });
      log.info({
        checkpoint: "processCallback_vote_result",
        checkoutId,
        voteSuccess: voteResult.success,
        voteReason: voteResult.reason || voteResult.alreadyProcessed ? "already_processed" : "unknown",
      });
      if (voteResult.success) {
        await markCallbackProcessed(idempotencyKey, { type: 'vote', checkoutId });
        return { alreadyProcessed: voteResult.alreadyProcessed || false, handled: "vote" };
      }
    } catch (error) {
      log.warn({ err: error, checkoutId }, "Vote reconciliation failed; continuing with order reconciliation");
    }
    const contributionResult = await settleMpesaContribution(checkoutId, callbackAmount, receipt, phone);
    if (contributionResult.settled) return { ...contributionResult, handled: "contribution", idempotencyKey };
  } else {
    try {
      const voteResult = await handleVotePaymentFailure({
        checkoutRequestId: checkoutId,
        reason: callbackData.ResultDesc || "Payment cancelled or failed",
      });
      log.info({
        checkpoint: "processCallback_vote_failure_result",
        checkoutId,
        voteFailureSuccess: voteResult.success,
      });
      if (voteResult.success) {
        await markCallbackProcessed(idempotencyKey, { type: 'vote-failure', checkoutId });
        return { handled: "vote" };
      }
    } catch (error) {
      log.warn({ err: error, checkoutId }, "Vote failure reconciliation failed; continuing with order reconciliation");
    }
  }

  const now = new Date();
  const result = await runPaymentTransaction(
    async (tx) => processOrderCallback(tx, checkoutId, callbackAmount, isSuccess, receipt, phone, now),
    { isolationLevel: "Serializable" }
  );

  if (result.handled) {
    if (result.orderIds?.length) {
      try {
        await queueOrderFulfillment(result.orderIds);
      } catch (error) {
        log.error({ err: error, orderIds: result.orderIds }, "Failed to queue paid ticket delivery; scheduled recovery will retry");
      }
    }
    await markCallbackProcessed(idempotencyKey, { type: 'order', checkoutId, result });
    return { ...result, alreadyProcessed: false, idempotencyKey };
  }
  await recordUnmatchedMpesaPayment({
    checkoutId,
    merchantRequestId: MerchantRequestID,
    resultCode,
    callbackAmount,
  });
  await markCallbackProcessed(idempotencyKey, { type: "unmatched", checkoutId });
  return { ...result, handled: "unmatched", alreadyProcessed: false, idempotencyKey };
}

export async function POST(request) {
  try {
    const configIssue = getMpesaCallbackConfigIssue();
    if (configIssue) {
      log.error({ issue: configIssue }, "M-Pesa callback endpoint is not securely configured");
      return NextResponse.json({ ResultCode: 1, ResultDesc: "Callback endpoint is not configured" }, { status: 503 });
    }

    const clientIp = extractClientIp(request);
    const rl = await checkRateLimit(`mpesa_callback:${clientIp}`, Math.max(100, Number(process.env.MPESA_CALLBACK_RATE_LIMIT || 5000)), 60 * 1000);
    if (!rl.allowed) {
      return NextResponse.json({ ResultCode: 1, ResultDesc: "Too many requests" }, { status: 429, headers: { "Retry-After": String(Math.ceil((rl.resetAt - Date.now()) / 1000)) } });
    }

    const signature = request.headers.get("x-mpesa-signature");
    if (process.env.NODE_ENV === "production" && !signature) {
      return NextResponse.json({ ResultCode: 1, ResultDesc: "Missing callback signature" }, { status: 401 });
    }
    const rawBody = await request.text();
    if (rawBody.length > 64 * 1024) {
      return NextResponse.json({ ResultCode: 1, ResultDesc: "Request body too large" }, { status: 413 });
    }
    const validation = validateJsonRequest(request, { maxBodyBytes: 64 * 1024 });
    if (!validation.ok) {
      return NextResponse.json({ ResultCode: 1, ResultDesc: validation.error }, { status: validation.status });
    }

    let body;
    try { body = JSON.parse(rawBody); }
    catch { return NextResponse.json({ ResultCode: 1, ResultDesc: "Malformed JSON" }, { status: 400 }); }

    const callbackData = body?.Body?.stkCallback;
    if (!callbackData) {
      return NextResponse.json({ ResultCode: 1, ResultDesc: "Invalid callback data" }, { status: 400 });
    }

    const timestampCheck = validateCallbackTimestamp(callbackData);
    if (!timestampCheck.valid) {
      log.warn({ clientIp, reason: timestampCheck.reason }, "Callback timestamp validation failed");
      return NextResponse.json({ ResultCode: 1, ResultDesc: "Invalid callback timestamp" }, { status: 400 });
    }

    const securityCheck = await verifyCallbackSecurity(request, rawBody, signature);
    if (!securityCheck.allowed) {
      return NextResponse.json({ ResultCode: 1, ResultDesc: securityCheck.reason }, { status: 403 });
    }

    const callbackSecret = process.env.MPESA_CALLBACK_SECRET?.trim() || "";
    if (signature && callbackSecret && !verifyMpesaToken(rawBody, signature, callbackSecret)) {
      log.warn({ clientIp }, "M-Pesa callback signature verification failed");
      return NextResponse.json({ ResultCode: 1, ResultDesc: "Invalid signature" }, { status: 401 });
    }

    const { ResultCode: resultCodeVal, CheckoutRequestID, MerchantRequestID } = callbackData;
    const checkoutId = CheckoutRequestID || MerchantRequestID;
    
    log.info({
      checkpoint: "POST_callback_received",
      checkoutId,
      resultCode: resultCodeVal,
      clientIp,
    });

    if (resultCodeVal === undefined || resultCodeVal === null) {
      return NextResponse.json({ ResultCode: 1, ResultDesc: "Missing ResultCode" }, { status: 400 });
    }

    const result = await processCallback(callbackData, String(resultCodeVal));
    
    log.info({
      checkpoint: "POST_callback_processed",
      checkoutId,
      handled: result.handled,
      alreadyProcessed: result.alreadyProcessed,
    });
    
    if (result.handled === "vote") {
      await createAuditLog({
        entityType: "MPESA_CALLBACK",
        entityId: checkoutId || "unknown",
        action: "MPESA_VOTE_CALLBACK_PROCESSED",
        ipAddress: clientIp,
        details: { resultCode: String(resultCodeVal), idempotencyKey: result.idempotencyKey },
      });
    } else if (result.handled === true) {
      await createAuditLog({
        entityType: "MPESA_CALLBACK",
        entityId: checkoutId || "unknown",
        action: "MPESA_ORDER_CALLBACK_PROCESSED",
        ipAddress: clientIp,
        details: { resultCode: String(resultCodeVal), flaggedForReview: result.flaggedForReview || false, idempotencyKey: result.idempotencyKey },
      });
    } else if (result.handled === "service-booking") {
      await createAuditLog({
        entityType: "MPESA_CALLBACK",
        entityId: checkoutId || "unknown",
        action: "MPESA_SERVICE_BOOKING_CALLBACK_PROCESSED",
        ipAddress: clientIp,
        details: { resultCode: String(resultCodeVal), settled: result.settled || false, idempotencyKey: result.idempotencyKey },
      });
    }
    
    return NextResponse.json({ ResultCode: 0, ResultDesc: "Accepted" });
  } catch (error) {
    await createAuditLog({
      entityType: "MPESA_CALLBACK",
      entityId: "unknown",
      action: "MPESA_CALLBACK_ERROR",
      ipAddress: clientIp,
      details: { error: error?.message, errorType: error?.name },
    });
    log.error({ errorType: error?.name, message: error?.message }, 'M-Pesa callback processing failed');
    return NextResponse.json({ ResultCode: 1, ResultDesc: "Server Error" }, { status: 500 });
  }
}

export async function PUT(request) {
  try {
    const clientIp = extractClientIp(request);
    const rl = await checkRateLimit(`mpesa_callback:${clientIp}`, Math.max(100, Number(process.env.MPESA_CALLBACK_RATE_LIMIT || 5000)), 60 * 1000);
    if (!rl.allowed) {
      return NextResponse.json({ ResultCode: 1, ResultDesc: "Too many requests" }, { status: 429, headers: { "Retry-After": String(Math.ceil((rl.resetAt - Date.now()) / 1000)) } });
    }

    const signature = request.headers.get("x-mpesa-signature");
    const rawBody = await request.text();
    if (rawBody.length > 64 * 1024) {
      return NextResponse.json({ ResultCode: 1, ResultDesc: "Request body too large" }, { status: 413 });
    }
    const validation = validateJsonRequest(request, { maxBodyBytes: 64 * 1024 });
    if (!validation.ok) {
      return NextResponse.json({ ResultCode: 1, ResultDesc: validation.error }, { status: validation.status });
    }

    let body;
    try { body = JSON.parse(rawBody); }
    catch { return NextResponse.json({ ResultCode: 1, ResultDesc: "Malformed JSON" }, { status: 400 }); }

    const callbackData = body?.Body?.stkCallback;
    if (!callbackData) {
      return NextResponse.json({ ResultCode: 1, ResultDesc: "Invalid callback data" }, { status: 400 });
    }

    const timestampCheck = validateCallbackTimestamp(callbackData);
    if (!timestampCheck.valid) {
      log.warn({ clientIp, reason: timestampCheck.reason }, "Callback timestamp validation failed");
      return NextResponse.json({ ResultCode: 1, ResultDesc: "Invalid callback timestamp" }, { status: 400 });
    }

    const securityCheck = await verifyCallbackSecurity(request, rawBody, signature);
    if (!securityCheck.allowed) {
      return NextResponse.json({ ResultCode: 1, ResultDesc: securityCheck.reason }, { status: 403 });
    }

    const callbackSecret = process.env.MPESA_CALLBACK_SECRET || "";
    const hasConfiguredSecret = Boolean(callbackSecret) && callbackSecret !== 'replace_with_strong_random_32_char_value_using_openssl_rand';
    if (signature && hasConfiguredSecret && !verifyMpesaToken(rawBody, signature, callbackSecret)) {
        await createAuditLog({
          entityType: "MPESA_CALLBACK",
          entityId: "unknown",
          action: "MPESA_SIGNATURE_INVALID",
          ipAddress: clientIp,
          details: { reason: "Signature verification failed", method: "PUT" },
        });
        log.warn({ clientIp }, "M-Pesa callback signature verification failed");
        return NextResponse.json({ ResultCode: 1, ResultDesc: "Invalid signature" }, { status: 401 });
    }

    const { CheckoutRequestID } = callbackData;
    if (!CheckoutRequestID) return NextResponse.json({ ResultCode: 0, ResultDesc: "Accepted" });

    const putResult = await processCallback(callbackData, callbackData.ResultCode);
    await createAuditLog({
      entityType: "MPESA_CALLBACK",
      entityId: CheckoutRequestID,
      action: "MPESA_CALLBACK_PUT_PROCESSED",
      ipAddress: clientIp,
      details: { resultCode: String(callbackData.ResultCode), handled: putResult.handled, idempotencyKey: putResult.idempotencyKey },
    });
    return NextResponse.json({ ResultCode: 0, ResultDesc: "Accepted" });
  } catch (error) {
    await createAuditLog({
      entityType: "MPESA_CALLBACK",
      entityId: "unknown",
      action: "MPESA_CALLBACK_PUT_ERROR",
      ipAddress: clientIp,
      details: { error: error?.message, errorType: error?.name },
    });
    log.error({ errorType: error?.name, message: error?.message }, 'M-Pesa PUT idempotency handler failed');
    return NextResponse.json({ ResultCode: 1, ResultDesc: "Server Error" }, { status: 500 });
  }
}
