import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import prisma from "@/lib/prisma";
import logger from "@/lib/logger";
import { checkRateLimit } from "@/lib/redisRateLimiter";

const log = logger.child({ route: "/api/stkpush" });

export const dynamic = "force-dynamic";

export async function POST(request) {
  try {
    // ✅ 1. App Router Authentication (allow trusted internal calls)
    let userId;
    const serviceSecret = request.headers.get('x-service-secret');
    const forwardedUserId = request.headers.get('x-user-id');

    if (serviceSecret && process.env.INTERNAL_SERVICE_SECRET && serviceSecret === process.env.INTERNAL_SERVICE_SECRET) {
      // Trusted server-to-server call
      userId = forwardedUserId;
    } else {
      // Development fallback: if INTERNAL_SERVICE_SECRET is not configured and we're on localhost,
      // allow an internal call signing via forwarded user id. This helps local testing only.
      const isDev = process.env.NODE_ENV !== 'production';
      const host = request.headers.get('host') || '';
      const fwdFor = request.headers.get('x-forwarded-for') || '';
      if (!process.env.INTERNAL_SERVICE_SECRET && isDev && forwardedUserId && (host.includes('localhost') || fwdFor.includes('127.0.0.1') || fwdFor.includes('::1'))) {
        log.warn({ forwardedUserId, host, fwdFor }, 'Development fallback: accepting forwarded user id for /api/stkpush (set INTERNAL_SERVICE_SECRET for production)');
        userId = forwardedUserId;
      } else {
        const authRes = await auth();
        userId = authRes.userId;
      }
    }

    if (!userId) {
      return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
    }
    
    const { amount, phone, orderId, orderIds } = await request.json();

    // Rate limit payment attempts per IP/user to prevent abuse
    const ip = request.headers.get('x-forwarded-for') || request.headers.get('x-real-ip') || 'global';
    const rl = await checkRateLimit(`stkpush:${ip}`, 5, 60 * 1000);
    if (!rl.allowed) {
      log.warn({ ip, rl }, 'STK push rate limited');
      return NextResponse.json({ success: false, error: 'Too many requests' }, { status: 429 });
    }

    // 🔐 2. Server-side payment amount validation
    const paymentOrderIds = Array.isArray(orderIds)
      ? orderIds.filter((id) => typeof id === "string" && id.trim()).map((id) => id.trim())
      : typeof orderId === "string" && orderId.trim()
        ? [orderId.trim()]
        : [];

    if (paymentOrderIds.length === 0) {
      log.warn({ userId }, "Missing orderId for payment validation");
      return NextResponse.json({ success: false, error: "Missing orderId" }, { status: 400 });
    }

    // Fetch order from database to validate amount
    const orders = await prisma.order.findMany({
      where: { id: { in: paymentOrderIds } },
      select: { userId: true, total: true, isPaid: true },
    });

    if (orders.length !== paymentOrderIds.length) {
      log.warn({ userId, orderIds: paymentOrderIds }, "Order not found for payment validation");
      return NextResponse.json({ success: false, error: "Order not found" }, { status: 404 });
    }

    // Verify order belongs to authenticated user
    const unauthorizedOrder = orders.find((order) => order.userId !== userId);
    if (unauthorizedOrder) {
      log.error({ userId, orderIds: paymentOrderIds, orderUserId: unauthorizedOrder.userId }, "User attempting to pay for another user's order");
      return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
    }

    // Verify order not already paid
    if (orders.some((order) => order.isPaid)) {
      log.warn({ userId, orderIds: paymentOrderIds }, "Attempting to pay already-paid order");
      return NextResponse.json({ success: false, error: "Order already paid" }, { status: 400 });
    }

    // Validate client amount matches database total (with floating point tolerance)
    const serverTotal = orders.reduce((sum, order) => sum + Number(order.total), 0);
    const clientAmount = Number(amount);
    const tolerance = 0.01; // Allow 0.01 variance for floating point

    if (Math.abs(serverTotal - clientAmount) > tolerance) {
      log.error(
        { userId, orderIds: paymentOrderIds, clientAmount, serverTotal, difference: Math.abs(serverTotal - clientAmount) },
        "Payment amount mismatch - possible tampering or fraud"
      );
      return NextResponse.json(
        { success: false, error: "Payment amount mismatch" },
        { status: 400 }
      );
    }

    // Validate amount is positive and reasonable (less than 1M KES)
    if (clientAmount <= 0 || clientAmount > 1000000) {
      log.error({ userId, orderIds: paymentOrderIds, clientAmount }, "Invalid payment amount");
      return NextResponse.json({ success: false, error: "Invalid amount" }, { status: 400 });
    }

    // ✅ 3. Fetch credentials securely from environment variables
    const shortcode = process.env.MPESA_SHORTCODE?.trim();
    const passkey   = process.env.MPESA_PASSKEY?.trim();
    const callback  = process.env.MPESA_CALLBACK_URL?.trim();
    const consumerKey    = process.env.MPESA_CONSUMER_KEY?.trim();
    const consumerSecret = process.env.MPESA_CONSUMER_SECRET?.trim();

    // 4. Dynamic Debugger Block: Identifies exactly which key is undefined
    const missingVars = [];
    if (!shortcode) missingVars.push("MPESA_SHORTCODE");
    if (!passkey) missingVars.push("MPESA_PASSKEY");
    if (!callback) missingVars.push("MPESA_CALLBACK_URL");
    if (!consumerKey) missingVars.push("MPESA_CONSUMER_KEY");
    if (!consumerSecret) missingVars.push("MPESA_CONSUMER_SECRET");

    if (missingVars.length > 0) {
      throw new Error(`❌ Missing these specific variables: ${missingVars.join(", ")}`);
    }

    const environment = process.env.MPESA_ENVIRONMENT || "sandbox";
    const baseUrl =
      environment === "production"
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
    const now = new Date();
    const eatOffset = 3 * 60 * 60 * 1000; // EAT is UTC+3
    const eatDate = new Date(now.getTime() + eatOffset);
    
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
      PartyA: phone,              
      PartyB: shortcode,
      PhoneNumber: phone,
      CallBackURL: callback,
      AccountReference: "NexaAfrica",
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
        await prisma.order.updateMany({
          where: { id: { in: paymentOrderIds } },
          data: {
            checkoutRequestId: data.CheckoutRequestID,
            mpesaPhone: String(phone),
          },
        });
      }

      return NextResponse.json({ success: true, data });
    } else {
      return NextResponse.json(
        { success: false, error: data.ResponseDescription || "Rejected", data },
        { status: 400 }
      );
    }
  } catch (error) {
    log.error({ err: error }, 'STK Push failed');
    const isDev = process.env.NODE_ENV !== 'production';
    const safeHeaderValue = (value) =>
      String(value ?? '')
        .replace(/[^\x20-\x7E]/g, '')
        .slice(0, 200);

    const responseBody = {
      success: false,
      error: isDev && error?.message ? safeHeaderValue(error.message) : 'Payment processing failed',
    };
    if (isDev) {
      responseBody.rawBody = error?.rawBody || undefined;
      responseBody.responseStatus = error?.responseStatus || undefined;
      responseBody.responseContentType = error?.responseContentType || undefined;
      responseBody.source = error?.source || 'stkpush';
    }

    const response = NextResponse.json(responseBody, { status: 500 });
    response.headers.set('x-node-env', process.env.NODE_ENV || 'undefined');
    if (error?.message) {
      response.headers.set('x-stk-error', safeHeaderValue(error.message));
    }
    if (error?.rawBody) {
      response.headers.set('x-stk-raw-body', safeHeaderValue(error.rawBody));
    }
    if (error?.responseStatus) {
      response.headers.set('x-stk-response-status', String(error.responseStatus));
    }
    if (error?.responseContentType) {
      response.headers.set('x-stk-response-content-type', safeHeaderValue(error.responseContentType));
    }
    return response;
  }
}
