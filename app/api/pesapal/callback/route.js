import { NextResponse } from "next/server";
import { settlePesapalPayment } from "@/lib/pesapalSettlement";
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
  if (!trackingId) {
    if (redirect) return NextResponse.redirect(new URL("/orders?payment=missing", request.url));
    return NextResponse.json({ error: "OrderTrackingId is required" }, { status: 400 });
  }

  try {
    const result = await settlePesapalPayment(trackingId);
    if (redirect) {
      const destination = result.settled || result.alreadyPaid ? "/orders?payment=success" : "/orders?payment=pending";
      return NextResponse.redirect(new URL(destination, request.url));
    }
    return NextResponse.json({ orderNotificationType: "IPNCHANGE", orderTrackingId: trackingId, status: result.settled ? 1 : 0 });
  } catch (error) {
    log.error({ err: error, trackingId }, "Pesapal callback processing failed");
    if (redirect) return NextResponse.redirect(new URL("/orders?payment=error", request.url));
    return NextResponse.json({ orderNotificationType: "IPNCHANGE", orderTrackingId: trackingId, status: 0 }, { status: 200 });
  }
}

export async function GET(request) {
  const url = new URL(request.url);
  return handleCallback(request, { redirect: url.searchParams.has("OrderMerchantReference") || url.searchParams.has("orderMerchantReference") });
}

export async function POST(request) {
  return handleCallback(request, { redirect: false });
}
