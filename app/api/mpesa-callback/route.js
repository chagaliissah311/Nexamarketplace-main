//app/api/mpesa-callback/route.js//

import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { v4 as uuidv4 } from "uuid";
import logger from "@/lib/logger";
import { captureException, startSpan } from "@/lib/sentry";
import crypto from "crypto";
import { invalidateCacheTag } from '@/lib/cache';
import { checkRateLimit } from "@/lib/redisRateLimiter";
import { selectCallbackOrderCandidates } from "@/lib/mpesaCallbackMatching";
import { validateJsonRequest } from "@/lib/requestValidation";

const log = logger.child({ route: "/api/mpesa-callback" });

export const dynamic = 'force-dynamic';

/**
 * 🔐 Verify M-Pesa callback token
 * The callback sender must sign the exact raw request body using HMAC-SHA256
 * with the shared secret stored in MPESA_CALLBACK_SECRET.
 *
 * Header: x-mpesa-signature
 */
function verifyMpesaToken(requestBody, signature) {
  const callbackSecret = process.env.MPESA_CALLBACK_SECRET || "";
  
  if (!callbackSecret) {
    log.error({}, "❌ MPESA_CALLBACK_SECRET not configured - callback verification will always fail");
    return false;
  }

  // Create HMAC-SHA256 signature of the body
  const bodyString = typeof requestBody === "string" ? requestBody : JSON.stringify(requestBody);
  const expectedSignature = crypto
    .createHmac("sha256", callbackSecret)
    .update(bodyString)
    .digest("hex");

  const signatureBuffer = Buffer.from((signature || "").trim().toLowerCase(), "utf8");
  const expectedBuffer = Buffer.from(expectedSignature.toLowerCase(), "utf8");

  if (signatureBuffer.length !== expectedBuffer.length) {
    log.error(
      {
        signatureProvided: signature?.substring(0, 10) + "...",
        expectedLength: expectedBuffer.length,
        actualLength: signatureBuffer.length,
        secretConfigured: !!callbackSecret,
      },
      "Signature length mismatch"
    );
    return false;
  }

  const isValid = crypto.timingSafeEqual(signatureBuffer, expectedBuffer);

  if (!isValid) {
    log.error(
      {
        signatureProvided: signature?.substring(0, 10) + "...",
        expectedSignature: expectedSignature.substring(0, 10) + "...",
        secretConfigured: !!callbackSecret,
      },
      "Signature mismatch"
    );
  }

  return isValid;
}

async function generateUniqueInvoiceCode(year, tx) {
  for (let attempt = 0; attempt < 3; attempt++) {
    const random = uuidv4().slice(0, 8).toUpperCase();
    const candidate = `INV-${year}-${random}`;
    const existing = await tx.order.findFirst({
      where: { invoiceCode: candidate },
      select: { id: true },
    });
    if (!existing) return candidate;
  }
  const fallback = `INV-${year}-${uuidv4().slice(0, 12).toUpperCase()}`;
  return fallback;
}

async function processCallback(callbackData, resultCode) {
  const { MerchantRequestID, CheckoutRequestID } = callbackData;

  const checkoutId = CheckoutRequestID || MerchantRequestID;
  const isSuccess = String(resultCode) === "0";

  const items = callbackData.CallbackMetadata?.Item || [];
  const receipt = items.find((i) => i.Name === "MpesaReceiptNumber")?.Value;
  const phone = items.find((i) => i.Name === "PhoneNumber")?.Value;
  const callbackAmount = items.find((i) => i.Name === "Amount")?.Value;

  const now = new Date();
  const year = now.getFullYear();

  await prisma.$transaction(
    async (tx) => {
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
            createdAt: {
              gte: new Date(Date.now() - 15 * 60 * 1000),
            },
          },
          include: { orderItems: true },
          orderBy: { createdAt: "desc" },
        });

        matchedOrders = selectCallbackOrderCandidates(recentUnpaidOrders, checkoutId, callbackAmount, now);
      }

      if (matchedOrders.length === 0) {
        return { alreadyProcessed: false, handled: false };
      }

      if (matchedOrders[0].mpesaCallbackProcessedAt) {
        log.warn({ checkoutId, event: "idempotency_skip" }, "Duplicate callback received — already processed");
        return { alreadyProcessed: true, handled: false };
      }

      if (isSuccess) {
        // 🔍 AMOUNT VERIFICATION: Check if callback amount matches order total
        const targetOrder = matchedOrders[0];
        const expectedAmount = targetOrder.total;
        const amountMismatch = callbackAmount && String(callbackAmount) !== String(expectedAmount);

        if (amountMismatch) {
          log.error({
            checkoutId,
            expected: expectedAmount,
            received: callbackAmount,
            diff: Math.abs(expectedAmount - callbackAmount)
          }, "🚨 Amount mismatch in MPESA callback - possible fraud attempt");

          // Flag order for review instead of auto-confirming
          await tx.order.updateMany({
            where: { id: { in: matchedOrders.map((order) => order.id) } },
            data: {
              status: "REQUIRES_REVIEW",
              mpesaAmountMismatch: callbackAmount ? Number(callbackAmount) : null,
              mpesaReceipt: receipt ? String(receipt) : undefined,
              mpesaPhone: phone ? String(phone) : undefined,
              mpesaCallbackProcessedAt: now,
              generatedAt: now,
            },
          });

          // Alert support team
          log.warn({
            checkoutId,
            orderId: matchedOrders[0].id,
            expected: expectedAmount,
            received: callbackAmount
          }, "⚠️ FRAUD DETECTION: Payment amount mismatch - order requires manual review");

          return { alreadyProcessed: false, handled: true, flaggedForReview: true };
        }

        if (['CANCELLED', 'EXPIRED', 'REQUIRES_REVIEW'].includes(targetOrder.status)) {
          log.warn({ checkoutId, orderId: targetOrder.id, status: targetOrder.status }, "M-Pesa callback received for order that should not be auto-confirmed");
          await tx.order.updateMany({
            where: { id: { in: matchedOrders.map((order) => order.id) } },
            data: {
              mpesaReceipt: receipt ? String(receipt) : undefined,
              mpesaPhone: phone ? String(phone) : undefined,
              mpesaCallbackProcessedAt: now,
              generatedAt: now,
            },
          });
          return { alreadyProcessed: false, handled: true };
        }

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
        if (targetOrder.status === 'BOOKING_REQUESTED') {
          nextStatus = 'VIEWING_SCHEDULED';
        } else if (targetOrder.status === 'VIEWING_SCHEDULED') {
          nextStatus = 'CONFIRMED';
        }

        if (targetOrder.status !== "VIEWING_SCHEDULED") {
          log.warn({ checkoutId, orderId: targetOrder.id, status: targetOrder.status, nextStatus }, "M-Pesa callback received for order not in VIEWING_SCHEDULED state; transitioning accordingly");
        }

        await tx.order.updateMany({
          where: { id: { in: matchedOrders.map((order) => order.id) } },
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
          where: { id: { in: matchedOrders.map((order) => order.id) } },
          data: {
            status: "CANCELLED",
            mpesaCallbackProcessedAt: now,
          },
        });
      }

      return { alreadyProcessed: false, handled: true };
    },
    { isolationLevel: "Serializable" }
  );

  // Invalidate product caches after transactional updates (ticketsSold / status changes)
  try {
    await invalidateCacheTag('cache:products:keys');
  } catch (e) {
    log.warn({ err: e.message }, 'Failed to invalidate product caches after mpesa callback');
  }

  return { alreadyProcessed: false };
}

export async function POST(request) {
  try {
    // 🔐 0. RATE LIMITING: Prevent DDoS and brute force attacks
    const clientIp = request.headers.get("x-forwarded-for") || 
                     request.headers.get("x-real-ip") || 
                     "unknown";
    
    const rl = await checkRateLimit(`mpesa_callback:${clientIp}`, 100, 60 * 1000);
    if (!rl.allowed) {
      log.warn({ clientIp, retryAfter: rl.resetAt }, "Rate limit exceeded on MPESA callback");
      return NextResponse.json(
        { ResultCode: 1, ResultDesc: "Too many requests" },
        { status: 429, headers: { "Retry-After": String(Math.ceil((rl.resetAt - Date.now()) / 1000)) } }
      );
    }

    // 🔐 1. Safaricom Daraja callbacks do not include x-mpesa-signature by default.
    // Signature verification is only enforced when MPESA_CALLBACK_SECRET is configured.
    const signature = request.headers.get("x-mpesa-signature");
    const rawBody = await request.text();
    if (rawBody.length > 64 * 1024) {
      return NextResponse.json(
        { ResultCode: 1, ResultDesc: "Request body too large" },
        { status: 413 }
      );
    }

    const validation = validateJsonRequest(request, { maxBodyBytes: 64 * 1024 });
    if (!validation.ok) {
      return NextResponse.json(
        { ResultCode: 1, ResultDesc: validation.error },
        { status: validation.status }
      );
    }

    log.info({ bodyLength: rawBody.length, signaturePresent: !!signature }, "M-Pesa callback received");

    const hasConfiguredSecret = process.env.MPESA_CALLBACK_SECRET && process.env.MPESA_CALLBACK_SECRET !== 'replace_with_strong_random_32_char_value_using_openssl_rand';
    if (hasConfiguredSecret) {
      if (!signature) {
        log.warn({}, "M-Pesa callback missing signature header");
        return NextResponse.json(
          { ResultCode: 1, ResultDesc: "Missing signature" },
          { status: 401 }
        );
      }
      if (!verifyMpesaToken(rawBody, signature)) {
        log.error({ signature: signature?.substring(0, 10) + "..." }, "M-Pesa callback signature verification failed - possible spoofing attempt");
        return NextResponse.json(
          { ResultCode: 1, ResultDesc: "Invalid signature" },
          { status: 401 }
        );
      }
    } else {
      log.warn({}, "MPESA_CALLBACK_SECRET not configured - callback signature verification skipped");
    }

    // 2. Parse verified body
    let body;
    try {
      body = JSON.parse(rawBody);
    } catch (error) {
      log.error({ parseError: "Invalid JSON" }, "M-Pesa callback has invalid JSON");
      return NextResponse.json(
        { ResultCode: 1, ResultDesc: "Malformed JSON" },
        { status: 400 }
      );
    }

    const callbackData = body?.Body?.stkCallback;

    if (!callbackData) {
      return NextResponse.json(
        { ResultCode: 1, ResultDesc: "Invalid callback data" },
        { status: 400 }
      );
    }

    const resultCode = callbackData.ResultCode;
    if (resultCode === undefined || resultCode === null) {
      return NextResponse.json(
        { ResultCode: 1, ResultDesc: "Missing ResultCode" },
        { status: 400 }
      );
    }

    await processCallback(callbackData, String(resultCode));

    return NextResponse.json({ ResultCode: 0, ResultDesc: "Accepted" });
  } catch (error) {
    log.error({ errorType: error?.name, message: error?.message }, 'M-Pesa callback processing failed');
    // ✅ SANITIZED ERROR: Don't expose internal details to client
    return NextResponse.json(
      { ResultCode: 1, ResultDesc: "Server Error" }, 
      { status: 500 }
    );
  }
}

export async function PUT(request) {
  try {
    // 🔐 0. RATE LIMITING: Prevent DDoS and brute force attacks
    const clientIp = request.headers.get("x-forwarded-for") || 
                     request.headers.get("x-real-ip") || 
                     "unknown";
    
    const rl = await checkRateLimit(`mpesa_callback:${clientIp}`, 100, 60 * 1000);
    if (!rl.allowed) {
      log.warn({ clientIp, retryAfter: rl.resetAt }, "Rate limit exceeded on MPESA callback (PUT)");
      return NextResponse.json(
        { ResultCode: 1, ResultDesc: "Too many requests" },
        { status: 429, headers: { "Retry-After": String(Math.ceil((rl.resetAt - Date.now()) / 1000)) } }
      );
    }

    // 🔐 1. Safaricom Daraja callbacks do not include x-mpesa-signature by default.
    // Signature verification is only enforced when MPESA_CALLBACK_SECRET is configured.
    const signature = request.headers.get("x-mpesa-signature");
    const rawBody = await request.text();
    if (rawBody.length > 64 * 1024) {
      return NextResponse.json(
        { ResultCode: 1, ResultDesc: "Request body too large" },
        { status: 413 }
      );
    }

    const validation = validateJsonRequest(request, { maxBodyBytes: 64 * 1024 });
    if (!validation.ok) {
      return NextResponse.json(
        { ResultCode: 1, ResultDesc: validation.error },
        { status: validation.status }
      );
    }

    log.info({ bodyLength: rawBody.length, signaturePresent: !!signature }, "M-Pesa PUT callback received");

    const hasConfiguredSecret = process.env.MPESA_CALLBACK_SECRET && process.env.MPESA_CALLBACK_SECRET !== 'replace_with_strong_random_32_char_value_using_openssl_rand';
    if (hasConfiguredSecret) {
      if (!signature) {
        log.warn({}, "M-Pesa PUT callback missing signature header");
        return NextResponse.json(
          { ResultCode: 1, ResultDesc: "Missing signature" },
          { status: 401 }
        );
      }
      if (!verifyMpesaToken(rawBody, signature)) {
        log.error({ signature: signature?.substring(0, 10) + "..." }, "M-Pesa PUT callback signature verification failed - possible spoofing attempt");
        return NextResponse.json(
          { ResultCode: 1, ResultDesc: "Invalid signature" },
          { status: 401 }
        );
      }
    } else {
      log.warn({}, "MPESA_CALLBACK_SECRET not configured - PUT callback signature verification skipped");
    }

    // 2. Parse verified body
    let body;
    try {
      body = JSON.parse(rawBody);
    } catch (error) {
      log.error({ parseError: "Invalid JSON" }, "M-Pesa PUT callback has invalid JSON");
      return NextResponse.json(
        { ResultCode: 1, ResultDesc: "Malformed JSON" },
        { status: 400 }
      );
    }

    const callbackData = body?.Body?.stkCallback;

    if (!callbackData) {
      return NextResponse.json(
        { ResultCode: 1, ResultDesc: "Invalid callback data" },
        { status: 400 }
      );
    }

    const { CheckoutRequestID, MerchantRequestID } = callbackData;

    if (!CheckoutRequestID && !MerchantRequestID) {
      return NextResponse.json({ ResultCode: 0, ResultDesc: "Accepted" });
    }

    await processCallback(callbackData, callbackData.ResultCode);

    return NextResponse.json({ ResultCode: 0, ResultDesc: "Accepted" });
  } catch (error) {
    log.error({ errorType: error?.name, message: error?.message }, 'M-Pesa PUT idempotency handler failed');
    // ✅ SANITIZED ERROR: Don't expose internal details to client
    return NextResponse.json(
      { ResultCode: 1, ResultDesc: "Server Error" }, 
      { status: 500 }
    );
  }
}
