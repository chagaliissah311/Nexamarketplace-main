import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { getPaymentTestUser } from "@/lib/paymentTestAuth";
import { checkRateLimit } from "@/lib/redisRateLimiter";
import { createPendingContributionOrder, saveContributionCheckout } from "@/modules/contributions/index.js";

export const dynamic = "force-dynamic";

function normalizePhone(phone) {
  const digits = String(phone || "").replace(/\D/g, "");
  if (digits.startsWith("254")) return digits;
  if (digits.startsWith("0")) return `254${digits.slice(1)}`;
  return digits;
}

export async function POST(request) {
  try {
    // Temporary sandbox fallback: explicit test key, account and expiry required.
    const body = await request.json();
    const { contributionId, phone } = body;
    let clerkUserId = null;
    try {
      clerkUserId = (await auth()).userId;
    } catch {
      // In test mode Clerk auth may be unavailable; fall back below.
    }
    const userId = clerkUserId || getPaymentTestUser(request, body?.userId);
    if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const limit = await checkRateLimit(`mpesa-contribution:${userId}`, 10, 60000);
    if (!limit.allowed) return NextResponse.json({ error: "Too many requests" }, { status: 429 });

    const normalizedPhone = normalizePhone(phone);
    if (!/^254\d{9,12}$/.test(normalizedPhone)) return NextResponse.json({ error: "Use phone format 2547XXXXXXXX" }, { status: 400 });

    const order = await createPendingContributionOrder(contributionId, userId, "MPESA");
    const shortcode = process.env.MPESA_SHORTCODE?.trim();
    const passkey = process.env.MPESA_PASSKEY?.trim();
    const consumerKey = process.env.MPESA_CONSUMER_KEY?.trim();
    const consumerSecret = process.env.MPESA_CONSUMER_SECRET?.trim();
    if (!shortcode || !passkey || !consumerKey || !consumerSecret) throw new Error("M-Pesa credentials are not configured");
    const environment = (process.env.MPESA_ENVIRONMENT || "sandbox").trim().toLowerCase();
    const baseUrl = ["production", "prod", "live"].includes(environment) ? "https://api.safaricom.co.ke" : "https://sandbox.safaricom.co.ke";
    const tokenResponse = await fetch(`${baseUrl}/oauth/v1/generate?grant_type=client_credentials`, { headers: { Authorization: `Basic ${Buffer.from(`${consumerKey}:${consumerSecret}`).toString("base64")}` }, signal: AbortSignal.timeout(10_000) });
    const token = await tokenResponse.json();
    const now = new Date(Date.now() + 3 * 60 * 60 * 1000);
    const timestamp = `${now.getUTCFullYear()}${String(now.getUTCMonth() + 1).padStart(2, "0")}${String(now.getUTCDate()).padStart(2, "0")}${String(now.getUTCHours()).padStart(2, "0")}${String(now.getUTCMinutes()).padStart(2, "0")}${String(now.getUTCSeconds()).padStart(2, "0")}`;
    const response = await fetch(`${baseUrl}/mpesa/stkpush/v1/processrequest`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token.access_token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ BusinessShortCode: shortcode, Password: Buffer.from(`${shortcode}${passkey}${timestamp}`).toString("base64"), Timestamp: timestamp, TransactionType: "CustomerPayBillOnline", Amount: Math.round(Number(order.amount)), PartyA: normalizedPhone, PartyB: shortcode, PhoneNumber: normalizedPhone, CallBackURL: process.env.MPESA_CALLBACK_URL?.trim() || new URL("/api/mpesa-callback", request.url).toString(), AccountReference: `Study-${contributionId}`, TransactionDesc: "Study material payment" }),
      signal: AbortSignal.timeout(15_000),
    });
    const result = await response.json();
    if (!response.ok || result.ResponseCode !== "0" || !result.CheckoutRequestID) throw new Error(result.errorMessage || result.ResponseDescription || "M-Pesa STK push failed");
    await saveContributionCheckout(order.id, result.CheckoutRequestID, normalizedPhone);
    return NextResponse.json({ success: true, checkoutRequestId: result.CheckoutRequestID });
  } catch (error) {
    return NextResponse.json({ error: error.message || "M-Pesa checkout failed" }, { status: 500 });
  }
}
