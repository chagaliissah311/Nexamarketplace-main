import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import logger from "@/lib/logger";
import { checkRateLimit } from "@/lib/redisRateLimiter";
import { sanitizeErrorMessage } from "@/lib/sanitize";
import { createAuditLog } from "@/modules/administration";
import { verifyStkPayment } from "@/lib/mpesaStkQuery";
import { attachStkCheckout, claimVotePayment, findPaymentOrders, findPaymentVotes, findProcessingVotes, releaseVotePayment } from "@/modules/payments";
import { handleVotePaymentSuccess } from "@/modules/voting";
import { isPaymentProviderEnabled } from "@/lib/paymentProviderAvailability";
import { randomUUID } from "node:crypto";
import { initiateNexaPayStkPush } from "@/lib/nexaPay";

const log = logger.child({ route: "/api/stkpush" });

function normalizeMpesaPhone(phone) {
  const digits = String(phone || "").replace(/\D/g, "");
  if (digits.startsWith("254") && digits.length >= 12) return digits.slice(0, 15);
  if (digits.startsWith("0") && digits.length >= 10) return "254" + digits.slice(1);
  return digits;
}

export const dynamic = "force-dynamic";

export async function POST(request) {
  if (!isPaymentProviderEnabled("MPESA")) {
    return NextResponse.json({ success: false, error: "M-Pesa checkout is disabled. Please use PayHero." }, { status: 503 });
  }
  let claimedVoteId = null;
  try {
    // ✅ 1. App Router Authentication (allow trusted internal calls)
    let userId;
    const serviceSecret = request.headers.get('x-service-secret');
    const forwardedUserId = request.headers.get('x-user-id');

    if (serviceSecret && process.env.INTERNAL_SERVICE_SECRET && serviceSecret === process.env.INTERNAL_SERVICE_SECRET) {
      // Trusted server-to-server call
      userId = forwardedUserId;
    } else {
      const authRes = await auth();
      userId = authRes.userId;
    }

    if (!userId) {
      return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
    }
    
    const { amount, phone, orderId, orderIds } = await request.json();
    const normalizedPhone = normalizeMpesaPhone(phone);
    if (!/^254\d{9,12}$/.test(normalizedPhone)) {
      return NextResponse.json({ success: false, error: "Invalid phone number. Use format 2547XXXXXXXX" }, { status: 400 });
    }

    // Rate limit payment attempts per IP/user to prevent abuse
    const ip = request.headers.get('x-forwarded-for') || request.headers.get('x-real-ip') || 'global';
    const rl = await checkRateLimit(`stkpush:${ip}`, 5, 60 * 1000);
    if (!rl.allowed) {
      log.warn({ ip, rl }, 'STK push rate limited');
      return NextResponse.json({ success: false, error: 'Too many requests' }, { status: 429 });
    }

  // 🔐 2. Server-side payment amount validation — support both Order and Vote IDs
  const rawOrderIds = Array.isArray(orderIds)
    ? orderIds
    : typeof orderId === "string" && orderId.trim()
      ? [orderId.trim()]
      : [];
  const paymentOrderIds = rawOrderIds.filter((id) => typeof id === "string" && id.trim()).map((id) => id.trim());

  if (paymentOrderIds.length === 0 || paymentOrderIds.length > 10 || new Set(paymentOrderIds).size !== paymentOrderIds.length) {
    log.warn({ userId }, "Missing orderId for payment validation");
    return NextResponse.json({ success: false, error: "Provide between 1 and 10 unique payment IDs" }, { status: 400 });
  }

  const orders = await findPaymentOrders(paymentOrderIds);

  const voteIds = paymentOrderIds.filter((id) => !orders.find((o) => o.id === id));
  const votes = voteIds.length > 0
    ? await findPaymentVotes(voteIds)
    : [];

  if (orders.length + votes.length !== paymentOrderIds.length) {
    return NextResponse.json({ success: false, error: "One or more payment records were not found" }, { status: 404 });
  }
  // A vote is settled by one callback. Do not mix it with orders or other votes,
  // otherwise a single payment could be applied only partially.
  if (votes.length > 0 && (votes.length !== 1 || orders.length !== 0)) {
    return NextResponse.json({ success: false, error: "Pay each vote in a separate transaction" }, { status: 400 });
  }

  const paymentOrderTotal = (orders.reduce((s, o) => s + Number(o.total), 0) + votes.reduce((s, v) => s + Number(v.totalPrice) / 100, 0));
  if (paymentOrderTotal === 0) {
    return NextResponse.json({ success: false, error: "No valid orders or votes found" }, { status: 404 });
  }

  const unauthorizedOrders = orders.filter((order) => order.userId !== userId);
  const unauthorizedVotes = votes.filter((vote) => vote.userId !== userId);
  if (unauthorizedOrders.length > 0 || unauthorizedVotes.length > 0) {
    log.error({ userId, orderIds: paymentOrderIds }, "User attempting to pay for another user's order/vote");
    return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
  }

  const now = new Date();

  const staleProcessingVotes = await findProcessingVotes(userId, now);

  for (const vote of staleProcessingVotes) {
    if (!vote.checkoutRequestId) continue;
    try {
      const verification = await verifyStkPayment(vote.checkoutRequestId);
      if (!verification.verified || !verification.result?.CallbackMetadata?.Item) continue;

      const items = verification.result.CallbackMetadata.Item || [];
      const receipt = items.find((item) => item.Name === "MpesaReceiptNumber")?.Value;
      const phone = items.find((item) => item.Name === "PhoneNumber")?.Value;
      const amount = items.find((item) => item.Name === "Amount")?.Value;
      if (!receipt || !amount || !phone) continue;

      const reconciliation = await handleVotePaymentSuccess({
        checkoutRequestId: vote.checkoutRequestId,
        mpesaReceipt: receipt,
        callbackAmount: amount,
        callbackPhone: phone,
        gatewayResponse: verification.result,
      });

      if (reconciliation.success) {
        log.warn({ userId, voteId: vote.id, checkoutRequestId: vote.checkoutRequestId }, "Recovered a stale processing vote that was already paid");
        return NextResponse.json({ success: false, error: "This vote was already paid and confirmed. Please refresh the page." }, { status: 409 });
      }
    } catch (error) {
      log.warn({ err: error, voteId: vote.id, checkoutRequestId: vote.checkoutRequestId }, "Failed to reconcile stale processing vote");
    }
  }

  if (orders.some((order) => order.isPaid) || votes.some((vote) => vote.paymentStatus !== "PENDING" || !vote.paymentExpiresAt || vote.paymentExpiresAt <= now)) {
    log.warn({ userId, orderIds: paymentOrderIds }, "Attempting to pay already-paid order/vote");
    return NextResponse.json({ success: false, error: "Order/vote is not available for payment" }, { status: 400 });
  }

  // For multi-vote purchases, clientAmount matches sum of all vote/order totals
  const serverTotal = paymentOrderTotal;
  const clientAmount = Number(amount);
  const tolerance = 0.01;
  if (!Number.isFinite(clientAmount) || Math.abs(serverTotal - clientAmount) > tolerance) {
    log.error({ userId, orderIds: paymentOrderIds, clientAmount, serverTotal }, "Payment amount mismatch - possible tampering or fraud");
    return NextResponse.json({ success: false, error: "Payment amount mismatch" }, { status: 400 });
  }
  if (clientAmount <= 0 || clientAmount > 1000000) {
    return NextResponse.json({ success: false, error: "Invalid amount" }, { status: 400 });
  }
  if (!Number.isSafeInteger(serverTotal) || !Number.isSafeInteger(clientAmount)) {
    return NextResponse.json({ success: false, error: "Nexus Pay supports whole KES amounts only" }, { status: 400 });
  }

  if (votes.length === 1) {
    const claim = await claimVotePayment(votes[0].id, userId, now);
    if (claim.count !== 1) {
      return NextResponse.json({ success: false, error: "Vote is already being processed" }, { status: 409 });
    }
    claimedVoteId = votes[0].id;
  }

    if (isPaymentProviderEnabled("NEXAPAY")) {
      const accountReference = votes.length
        ? `VOTE-${votes[0].id}-${randomUUID()}`
        : `NEXA-${randomUUID()}`;
      const provider = await initiateNexaPayStkPush({
        amount: Math.round(clientAmount),
        phone: normalizedPhone,
        accountReference,
        transactionDesc: votes.length ? "NexaAfriqa vote payment" : "NexaAfriqa order payment",
      });
      await attachStkCheckout(orders.map((order) => order.id), voteIds, provider.checkoutRequestId, normalizedPhone);
      await createAuditLog({
        userId,
        entityType: "NEXAPAY_STK_PUSH",
        entityId: provider.checkoutRequestId,
        action: "NEXAPAY_STK_INITIATED",
        details: { amount: Number(amount), phone: normalizedPhone, orderIds: paymentOrderIds, voteIds },
      });
      claimedVoteId = null;
      return NextResponse.json({
        success: true,
        checkoutRequestId: provider.checkoutRequestId,
        data: { CheckoutRequestID: provider.checkoutRequestId },
      });
    }

    // ✅ 3. Fetch credentials securely from environment variables
    const shortcode = process.env.MPESA_SHORTCODE?.trim();
    const passkey   = process.env.MPESA_PASSKEY?.trim();
    const configuredCallback = process.env.MPESA_CALLBACK_URL?.trim();
    const callback = configuredCallback || new URL("/api/mpesa-callback", request.url).toString();
    const consumerKey    = process.env.MPESA_CONSUMER_KEY?.trim();
    const consumerSecret = process.env.MPESA_CONSUMER_SECRET?.trim();

    // 4. Dynamic Debugger Block: Identifies exactly which key is undefined
    const missingVars = [];
    if (!shortcode) missingVars.push("MPESA_SHORTCODE");
    if (!passkey) missingVars.push("MPESA_PASSKEY");
    if (!consumerKey) missingVars.push("MPESA_CONSUMER_KEY");
    if (!consumerSecret) missingVars.push("MPESA_CONSUMER_SECRET");

    if (missingVars.length > 0) {
      throw new Error(`❌ Missing these specific variables: ${missingVars.join(", ")}`);
    }

    const environment = (process.env.MPESA_ENVIRONMENT || "sandbox").trim().toLowerCase();
    const baseUrl =
      ["production", "prod", "live"].includes(environment)
        ? "https://api.safaricom.co.ke"
        : "https://sandbox.safaricom.co.ke";

    // ✅ 5. Generate OAuth token
    const authBase64 = Buffer.from(`${consumerKey}:${consumerSecret}`).toString("base64");
    const tokenUrl = `${baseUrl}/oauth/v1/generate?grant_type=client_credentials`;

    const tokenResponse = await fetch(tokenUrl, {
      method: "GET",
      headers: { Authorization: `Basic ${authBase64}` },
    });

    const tokenData = await tokenResponse.json();
    if (!tokenResponse.ok || !tokenData.access_token) {
      throw new Error(`Auth Failed: ${JSON.stringify(tokenData)}`);
    }
    const access_token = tokenData.access_token;

    // ✅ 6. Reliable Timestamp Generator
    const mpesaNow = new Date();
    const eatOffset = 3 * 60 * 60 * 1000; // EAT is UTC+3
    const eatDate = new Date(mpesaNow.getTime() + eatOffset);
    
    const timestamp = eatDate.getUTCFullYear().toString() +
      (eatDate.getUTCMonth() + 1).toString().padStart(2, '0') +
      eatDate.getUTCDate().toString().padStart(2, '0') +
      eatDate.getUTCHours().toString().padStart(2, '0') +
      eatDate.getUTCMinutes().toString().padStart(2, '0') +
      eatDate.getUTCSeconds().toString().padStart(2, '0');

    // ✅ 7. Password = base64(shortcode + passkey + timestamp)
    const password = Buffer.from(shortcode + passkey + timestamp).toString("base64");

    // ✅ 8. Construct STK Push payload
    const stkPayload = {
      BusinessShortCode: shortcode,
      Password: password,
      Timestamp: timestamp,
      TransactionType: "CustomerPayBillOnline",
      Amount: Math.round(amount),
      PartyA: normalizedPhone,
      PartyB: shortcode,
      PhoneNumber: normalizedPhone,
      CallBackURL: callback,
      AccountReference: "NexaAfriqa",
      TransactionDesc: "Cart Checkout Payment",
    };

    // ✅ 9. Trigger STK Push
    const stkResponse = await fetch(
      `${baseUrl}/mpesa/stkpush/v1/processrequest`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${access_token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(stkPayload),
      }
    );

    const rawStkText = await stkResponse.text();
    const responseContentType = stkResponse.headers.get('content-type') || '';
    const responseStatus = stkResponse.status;

    let data;
    try {
      data = JSON.parse(rawStkText);
    } catch (parseError) {
      const truncatedBody = rawStkText.slice(0, 200);
      const message = `Expected JSON from Safaricom STK push; status=${responseStatus}; content-type=${responseContentType}; body=${truncatedBody}`;
      log.error({ parseError: parseError.message, responseContentType, rawStkText }, 'Failed to parse Safaricom STK push response');

      const response = NextResponse.json(
        {
          success: false,
          error: 'Payment provider returned an invalid response. Please try again.',
          rawBody: truncatedBody,
          responseStatus,
          responseContentType,
        },
        { status: 502 }
      );
      response.headers.set('x-stk-error', message);
      return response;
    }

  if (data.ResponseCode === "0") {
    if (data.CheckoutRequestID) {
      await attachStkCheckout(orders.map((order) => order.id), voteIds, data.CheckoutRequestID, normalizedPhone);
      
      await createAuditLog({
        userId,
        entityType: "MPESA_STK_PUSH",
        entityId: data.CheckoutRequestID,
        action: "MPESA_STK_INITIATED",
        details: { amount: Number(amount), phone: normalizedPhone, orderIds: paymentOrderIds, voteIds },
      });
    }
    if (!data.CheckoutRequestID) {
      throw new Error("Payment provider did not return a checkout request ID");
    }
    claimedVoteId = null;

    return NextResponse.json({ success: true, data });
  } else {
    if (claimedVoteId) {
      await releaseVotePayment(claimedVoteId);
      claimedVoteId = null;
    }
    return NextResponse.json(
      { success: false, error: data.ResponseDescription || "Rejected", data },
      { status: 400 }
    );
  }
} catch (error) {
  if (claimedVoteId && error.paymentRejected) {
    await releaseVotePayment(claimedVoteId);
  }
  log.error({ err: error }, 'STK Push failed');
  const responseBody = {
    success: false,
    error: sanitizeErrorMessage(error, 'Payment processing failed'),
  };

  if (process.env.NODE_ENV === 'development') {
    responseBody.rawBody = error?.rawBody || undefined;
    responseBody.responseStatus = error?.responseStatus || undefined;
    responseBody.responseContentType = error?.responseContentType || undefined;
  }

  const response = NextResponse.json(responseBody, { status: 500 });
  if (process.env.NODE_ENV === 'development') {
    response.headers.set('x-node-env', 'development');
    if (error?.message) response.headers.set('x-stk-error', String(error.message).slice(0, 200));
    if (error?.rawBody) response.headers.set('x-stk-raw-body', String(error.rawBody).slice(0, 200));
    if (error?.responseStatus) response.headers.set('x-stk-response-status', String(error.responseStatus));
    if (error?.responseContentType) response.headers.set('x-stk-response-content-type', String(error.responseContentType).slice(0, 200));
  }
  return response;
}
}
