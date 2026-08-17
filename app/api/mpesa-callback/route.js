import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { v4 as uuidv4 } from "uuid";
import logger from "@/lib/logger";
import crypto from "crypto";
import { invalidateCacheTag } from '@/lib/cache';
import { checkRateLimit } from "@/lib/redisRateLimiter";
import { validateJsonRequest } from "@/lib/requestValidation";
import { handleVotePaymentSuccess, handleVotePaymentFailure } from "@/services/voting.service";
import { selectCallbackOrderCandidates } from "@/lib/mpesaCallbackMatching";
import { verifyStkPayment } from "@/lib/mpesaStkQuery";
import { 
  generateIdempotencyKey, 
  isCallbackProcessed, 
  markCallbackProcessed, 
  validateCallbackData 
} from "@/lib/mpesaIdempotency";

const log = logger.child({ route: "/api/mpesa-callback" });

export const dynamic = 'force-dynamic';

function verifyMpesaToken(requestBody, signature) {
  const callbackSecret = process.env.MPESA_CALLBACK_SECRET || "";
  if (!callbackSecret) {
    log.error({}, "MPESA_CALLBACK_SECRET not configured");
    return false;
  }
  const bodyString = typeof requestBody === "string" ? requestBody : JSON.stringify(requestBody);
  const expectedSignature = crypto.createHmac("sha256", callbackSecret).update(bodyString).digest("hex");
  const signatureBuffer = Buffer.from((signature || "").trim().toLowerCase(), "utf8");
  const expectedBuffer = Buffer.from(expectedSignature.toLowerCase(), "utf8");
  if (signatureBuffer.length !== expectedBuffer.length) return false;
  return crypto.timingSafeEqual(signatureBuffer, expectedBuffer);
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
  let matchedOrders = await tx.order.findMany({
    where: { checkoutRequestId: checkoutId },
    include: { orderItems: true },
    orderBy: { createdAt: "asc" },
  });

  if (matchedOrders.length === 0) {
    const recentUnpaidOrders = await tx.order.findMany({
      where: {
        paymentMethod: "MPESA",
        isPaid: false,
        status: { not: "CANCELLED" },
        createdAt: { gte: new Date(Date.now() - 15 * 60 * 1000) },
      },
      include: { orderItems: true },
      orderBy: { createdAt: "desc" },
    });
    matchedOrders = selectCallbackOrderCandidates(recentUnpaidOrders, checkoutId, callbackAmount, now);
  }

  if (matchedOrders.length === 0) {
    return { handled: false };
  }

  if (matchedOrders[0].mpesaCallbackProcessedAt) {
    log.warn({ checkoutId, event: "idempotency_skip" }, "Duplicate callback — already processed");
    return { handled: false, alreadyProcessed: true };
  }

  if (isSuccess) {
    const targetOrder = matchedOrders[0];
    const expectedAmount = targetOrder.total;
    const amountMismatch = callbackAmount && String(callbackAmount) !== String(expectedAmount);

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

    if (['CANCELLED', 'EXPIRED', 'REQUIRES_REVIEW'].includes(targetOrder.status)) {
      await tx.order.updateMany({
        where: { id: { in: matchedOrders.map((o) => o.id) } },
        data: {
          mpesaReceipt: receipt ? String(receipt) : undefined,
          mpesaPhone: phone ? String(phone) : undefined,
          mpesaCallbackProcessedAt: now,
          generatedAt: now,
        },
      });
      return { handled: true };
    }

    const year = now.getFullYear();
    const invoiceCode = await generateUniqueInvoiceCode(year, tx);
    const counter = await tx.$queryRaw`
      INSERT INTO invoice_counters ("id", "last_number", "updated_at")
      VALUES (1, 1, NOW())
      ON CONFLICT ("id") DO UPDATE SET "last_number" = invoice_counters."last_number" + 1, "updated_at" = NOW()
      RETURNING "last_number" AS "invoiceNumber"
    `;
    const row = Array.isArray(counter) ? counter[0] : counter;
    const invoiceNumber = row?.invoiceNumber ?? row?.last_number ?? matchedOrders.length;

    let nextStatus = targetOrder.status;
    if (targetOrder.status === 'BOOKING_REQUESTED') nextStatus = 'VIEWING_SCHEDULED';
    else if (targetOrder.status === 'VIEWING_SCHEDULED') nextStatus = 'CONFIRMED';

    await tx.order.updateMany({
      where: { id: { in: matchedOrders.map((o) => o.id) } },
      data: {
        status: nextStatus,
        isPaid: true,
        paymentMethod: "MPESA",
        mpesaReceipt: receipt ? String(receipt) : undefined,
        mpesaPhone: phone ? String(phone) : undefined,
        invoiceCode,
        invoiceNumber,
        generatedAt: now,
        mpesaCallbackProcessedAt: now,
      },
    });

    for (const order of matchedOrders) {
      for (const item of order.orderItems) {
        await tx.product.update({
          where: { id: item.productId },
          data: { ticketsSold: { increment: item.quantity } },
        });
      }
    }
  } else {
    await tx.order.updateMany({
      where: { id: { in: matchedOrders.map((o) => o.id) } },
      data: { status: "CANCELLED", mpesaCallbackProcessedAt: now },
    });
  }

  return { handled: true };
}

async function processCallback(callbackData, resultCode, { verifyWithProvider = false } = {}) {
  const { MerchantRequestID, CheckoutRequestID } = callbackData;
  const checkoutId = CheckoutRequestID || MerchantRequestID;
  const isSuccess = String(resultCode) === "0";

  // ✅ 1. Check data integrity first
  const validation = validateCallbackData(callbackData);
  if (!validation.valid) {
    log.error({ errors: validation.errors }, 'Invalid callback data');
    throw new Error(`Validation failed: ${validation.errors.join(', ')}`);
  }

  // ✅ 2. Generate and check idempotency key
  const idempotencyKey = generateIdempotencyKey(callbackData);
  const alreadyProcessed = await isCallbackProcessed(idempotencyKey);
  if (alreadyProcessed) {
    log.warn({ checkoutId, idempotencyKey }, 'Duplicate callback — already processed via idempotency key');
    return { handled: false, alreadyProcessed: true, idempotencyKey };
  }

  if (verifyWithProvider) {
    // An unsigned failure callback must not let an attacker cancel another user's vote.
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

  if (isSuccess) {
    const voteResult = await handleVotePaymentSuccess({
      checkoutRequestId: checkoutId,
      mpesaReceipt: receipt,
      callbackAmount,
      callbackPhone: phone,
    });
    if (voteResult.success) {
      // Mark as processed after successful handling
      await markCallbackProcessed(idempotencyKey, { type: 'vote', checkoutId });
      return { alreadyProcessed: voteResult.alreadyProcessed || false, handled: "vote" };
    }
  } else {
    const voteResult = await handleVotePaymentFailure({
      checkoutRequestId: checkoutId,
      reason: callbackData.ResultDesc || "Payment cancelled or failed",
    });
    if (voteResult.success) {
      // Mark as processed after successful handling
      await markCallbackProcessed(idempotencyKey, { type: 'vote-failure', checkoutId });
      return { handled: "vote" };
    }
  }

  const now = new Date();
  const result = await prisma.$transaction(
    async (tx) => processOrderCallback(tx, checkoutId, callbackAmount, isSuccess, receipt, phone, now),
    { isolationLevel: "Serializable" }
  );

  // ✅ 3. Mark callback as processed in Redis after successful database commit
  if (result.handled) {
    await markCallbackProcessed(idempotencyKey, { type: 'order', checkoutId, result });
  }

  return { ...result, alreadyProcessed: false, idempotencyKey };
}

export async function POST(request) {
  try {
    const clientIp = request.headers.get("x-forwarded-for") || request.headers.get("x-real-ip") || "unknown";
    const rl = await checkRateLimit(`mpesa_callback:${clientIp}`, 100, 60 * 1000);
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

    const hasConfiguredSecret = process.env.MPESA_CALLBACK_SECRET && process.env.MPESA_CALLBACK_SECRET !== 'replace_with_strong_random_32_char_value_using_openssl_rand';
    if (hasConfiguredSecret) {
      if (!signature) {
        return NextResponse.json({ ResultCode: 1, ResultDesc: "Missing signature" }, { status: 401 });
      }
      if (!verifyMpesaToken(rawBody, signature)) {
        return NextResponse.json({ ResultCode: 1, ResultDesc: "Invalid signature" }, { status: 401 });
      }
    } else {
      log.warn({}, "MPESA_CALLBACK_SECRET not configured - verifying callback with M-Pesa STK query");
    }

    let body;
    try { body = JSON.parse(rawBody); }
    catch { return NextResponse.json({ ResultCode: 1, ResultDesc: "Malformed JSON" }, { status: 400 }); }

    const callbackData = body?.Body?.stkCallback;
    if (!callbackData) {
      return NextResponse.json({ ResultCode: 1, ResultDesc: "Invalid callback data" }, { status: 400 });
    }

    const { ResultCode: resultCodeVal } = callbackData;
    if (resultCodeVal === undefined || resultCodeVal === null) {
      return NextResponse.json({ ResultCode: 1, ResultDesc: "Missing ResultCode" }, { status: 400 });
    }

    await processCallback(callbackData, String(resultCodeVal), { verifyWithProvider: !hasConfiguredSecret });
    return NextResponse.json({ ResultCode: 0, ResultDesc: "Accepted" });
  } catch (error) {
    log.error({ errorType: error?.name, message: error?.message }, 'M-Pesa callback processing failed');
    return NextResponse.json({ ResultCode: 1, ResultDesc: "Server Error" }, { status: 500 });
  }
}

export async function PUT(request) {
  try {
    const clientIp = request.headers.get("x-forwarded-for") || request.headers.get("x-real-ip") || "unknown";
    const rl = await checkRateLimit(`mpesa_callback:${clientIp}`, 100, 60 * 1000);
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

    const hasConfiguredSecret = process.env.MPESA_CALLBACK_SECRET && process.env.MPESA_CALLBACK_SECRET !== 'replace_with_strong_random_32_char_value_using_openssl_rand';
    if (hasConfiguredSecret) {
      if (!signature) {
        return NextResponse.json({ ResultCode: 1, ResultDesc: "Missing signature" }, { status: 401 });
      }
      if (!verifyMpesaToken(rawBody, signature)) {
        return NextResponse.json({ ResultCode: 1, ResultDesc: "Invalid signature" }, { status: 401 });
      }
    } else {
      log.warn({}, "MPESA_CALLBACK_SECRET not configured - verifying callback with M-Pesa STK query");
    }

    let body;
    try { body = JSON.parse(rawBody); }
    catch { return NextResponse.json({ ResultCode: 1, ResultDesc: "Malformed JSON" }, { status: 400 }); }

    const callbackData = body?.Body?.stkCallback;
    if (!callbackData) {
      return NextResponse.json({ ResultCode: 1, ResultDesc: "Invalid callback data" }, { status: 400 });
    }

    const { CheckoutRequestID } = callbackData;
    if (!CheckoutRequestID) return NextResponse.json({ ResultCode: 0, ResultDesc: "Accepted" });

    await processCallback(callbackData, callbackData.ResultCode, { verifyWithProvider: !hasConfiguredSecret });
    return NextResponse.json({ ResultCode: 0, ResultDesc: "Accepted" });
  } catch (error) {
    log.error({ errorType: error?.name, message: error?.message }, 'M-Pesa PUT idempotency handler failed');
    return NextResponse.json({ ResultCode: 1, ResultDesc: "Server Error" }, { status: 500 });
  }
}
