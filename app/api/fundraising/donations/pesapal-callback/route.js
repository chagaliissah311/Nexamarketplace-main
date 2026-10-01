import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { revalidateTag } from "next/cache";
import { invalidateCacheTag } from "@/lib/cache";
import { checkRateLimit } from "@/lib/redisRateLimiter";
import { extractClientIp } from "@/lib/mpesaSecurity";
import { settlePesapalFundraisingDonation, getFundraisingDonationStatusForDonor, FUNDRAISING_CAMPAIGNS_TAG, fundraisingActivityTag } from "@/modules/fundraising";
import logger from "@/lib/logger";

export const dynamic = "force-dynamic";
const MAX_CALLBACK_BODY_BYTES = 16 * 1024;
const log = logger.child({ route: "/api/fundraising/donations/pesapal-callback" });

async function handleCallback(request, { redirect } = {}) {
  const ipAddress = extractClientIp(request);
  const url = new URL(request.url);
  try {
    const rateLimit = await checkRateLimit(`fundraising-pesapal-callback:${ipAddress}`, 1_000, 60_000, { failClosed: true });
    if (!rateLimit.allowed) return NextResponse.json({ error: "Callback service unavailable or rate-limited" }, { status: rateLimit.status || 429 });

    let body = {};
    if (request.method === "POST") {
      const contentType = request.headers.get("content-type") || "";
      const rawBody = await request.text();
      if (new TextEncoder().encode(rawBody).byteLength > MAX_CALLBACK_BODY_BYTES) {
        return NextResponse.json({ error: "Callback body is too large" }, { status: 413 });
      }
      if (contentType.includes("application/json")) {
        try { body = JSON.parse(rawBody); }
        catch { return NextResponse.json({ error: "Invalid callback payload" }, { status: 400 }); }
        if (!body || typeof body !== "object" || Array.isArray(body)) return NextResponse.json({ error: "Invalid callback payload" }, { status: 400 });
      } else {
        body = Object.fromEntries(new URLSearchParams(rawBody));
      }
    }
    const trackingId = url.searchParams.get("OrderTrackingId") ||
      url.searchParams.get("orderTrackingId") ||
      url.searchParams.get("order_tracking_id") ||
      body.OrderTrackingId || body.orderTrackingId || body.order_tracking_id;
    const merchantReference = url.searchParams.get("OrderMerchantReference") ||
      url.searchParams.get("orderMerchantReference") ||
      url.searchParams.get("order_merchant_reference") ||
      body.OrderMerchantReference || body.orderMerchantReference || body.order_merchant_reference;
    if ((!trackingId || typeof trackingId !== "string") && (!merchantReference || typeof merchantReference !== "string")) {
      return NextResponse.json({ error: "OrderTrackingId or OrderMerchantReference is required" }, { status: 400 });
    }

    const result = await settlePesapalFundraisingDonation({ trackingId, merchantReference, ipAddress });
    if (result.settled) {
      revalidateTag(FUNDRAISING_CAMPAIGNS_TAG, "max");
      if (result.campaignId) await invalidateCacheTag(fundraisingActivityTag(result.campaignId));
    }
    if (redirect) {
      const donationId = url.searchParams.get("donationId");
      let donation = null;
      if (donationId) {
        const { userId } = await auth();
        if (userId) donation = await getFundraisingDonationStatusForDonor(donationId, userId);
      }
      if (donation?.campaign?.slug) {
        return NextResponse.redirect(new URL(`/fundraising/${encodeURIComponent(donation.campaign.slug)}?donationId=${encodeURIComponent(donation.id)}`, request.url));
      }
      const paymentState = result.settled ? "success" : "pending";
      return NextResponse.redirect(new URL(`/?fundraising=payment-${paymentState}`, request.url));
    }
    return NextResponse.json({
      orderNotificationType: "IPNCHANGE",
      orderTrackingId: trackingId,
      status: result.settled ? 1 : 0,
      result: result.reason || (result.alreadyProcessed ? "already_processed" : undefined),
    });
  } catch (error) {
    log.error({ errorCode: error?.code || (error?.name === "ZodError" ? "INVALID_CALLBACK" : "CALLBACK_PROCESSING_FAILED"), ipAddress }, "Fundraising Pesapal callback failed");
    return NextResponse.json({ orderNotificationType: "IPNCHANGE", status: 0 }, { status: 200 });
  }
}

export async function GET(request) {
  return handleCallback(request, { redirect: true });
}

export async function POST(request) {
  return handleCallback(request, { redirect: false });
}
