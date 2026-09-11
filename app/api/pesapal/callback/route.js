import { NextResponse } from "next/server";
import { settlePesapalPayment } from "@/modules/payments/index.js";
import { settlePesapalVote } from "@/lib/pesapalVoteSettlement";
import { settlePesapalContribution } from "@/lib/pesapalContributionSettlement";
import logger from "@/lib/logger";

const log = logger.child({ route: "/api/pesapal/callback" });
export const dynamic = "force-dynamic";

async function handleCallback(request, { redirect }) {
  const url = new URL(request.url);
  let body = {};
  if (request.method === "POST") {
    body = await request.json().catch(() => ({}));
  }
  const trackingId = url.searchParams.get("OrderTrackingId") ||
    url.searchParams.get("orderTrackingId") ||
    body.OrderTrackingId ||
    body.orderTrackingId;
  const merchantReference = url.searchParams.get("OrderMerchantReference") ||
    url.searchParams.get("orderMerchantReference") ||
    body.OrderMerchantReference ||
    body.orderMerchantReference;
  if (!trackingId && !merchantReference) {
    if (redirect) return NextResponse.redirect(new URL("/orders?payment=missing", request.url));
    return NextResponse.json({ error: "OrderTrackingId or OrderMerchantReference is required" }, { status: 400 });
  }

  try {
    let result = await settlePesapalPayment(trackingId, merchantReference);
    if (!result.settled && result.reason === "Order not found") {
      result = await settlePesapalVote(trackingId);
    }
    if (!result.settled && result.reason === "Vote not found") {
      result = await settlePesapalContribution(trackingId);
    }
    if (redirect) {
      const contributionId = url.searchParams.get("contributionId");
      const destination = contributionId
        ? `/study/contribution-${encodeURIComponent(contributionId)}?payment=${result.settled || result.alreadyPaid ? "success" : "pending"}`
        : (result.settled || result.alreadyPaid ? "/access?payment=success" : "/orders?payment=pending");
      return NextResponse.redirect(new URL(destination, request.url));
    }
    return NextResponse.json({ orderNotificationType: "IPNCHANGE", orderTrackingId: trackingId, status: result.settled || result.alreadyPaid ? 1 : 0 });
  } catch (error) {
    log.error({ err: error, trackingId }, "Pesapal callback processing failed");
    if (redirect) return NextResponse.redirect(new URL("/orders?payment=error", request.url));
    return NextResponse.json({ orderNotificationType: "IPNCHANGE", orderTrackingId: trackingId, status: 0 }, { status: 200 });
  }
}

export async function GET(request) {
  return handleCallback(request, { redirect: true });
}

export async function POST(request) {
  return handleCallback(request, { redirect: false });
}
