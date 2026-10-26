import { NextResponse } from "next/server";
import { settlePesapalPayment } from "@/modules/payments/index.js";
import { settlePesapalVote } from "@/lib/pesapalVoteSettlement";
import { settlePesapalContribution } from "@/lib/pesapalContributionSettlement";
import { reconcileServiceBookingPaymentCallback } from "@/modules/service-bookings";
import { settlePesapalFundraisingDonation } from "@/modules/fundraising";
import { extractClientIp } from "@/lib/mpesaSecurity";
import logger from "@/lib/logger";
import { settlePesapalStayPayment } from "@/modules/stays/index.js";
import { recordUnmatchedPesapalPayment, reconcileUnmatchedPesapalPayment } from "@/modules/stays/index.js";
import { getPesapalTransactionStatus } from "@/lib/pesapal";

const log = logger.child({ route: "/api/pesapal/callback" });
export const dynamic = "force-dynamic";

async function handleCallback(request, { redirect }) {
  const url = new URL(request.url);
  const ipAddress = extractClientIp(request);
  let body = {};
  if (request.method === "POST") {
    const contentType = request.headers.get("content-type") || "";
    if (contentType.includes("application/json")) {
      body = await request.json().catch(() => ({}));
    } else {
      const form = await request.text().catch(() => "");
      body = Object.fromEntries(new URLSearchParams(form));
    }
  }
  const trackingId = url.searchParams.get("OrderTrackingId") ||
    url.searchParams.get("orderTrackingId") ||
    url.searchParams.get("order_tracking_id") ||
    body.OrderTrackingId ||
    body.orderTrackingId ||
    body.order_tracking_id;
  const merchantReference = url.searchParams.get("OrderMerchantReference") ||
    url.searchParams.get("orderMerchantReference") ||
    url.searchParams.get("order_merchant_reference") ||
    body.OrderMerchantReference ||
    body.orderMerchantReference ||
    body.order_merchant_reference;
  if (!trackingId && !merchantReference) {
    if (redirect) return NextResponse.redirect(new URL("/orders?payment=missing", request.url));
    return NextResponse.json({ error: "OrderTrackingId or OrderMerchantReference is required" }, { status: 400 });
  }

  try {
    const fundraisingMerchantReference = typeof merchantReference === "string" && merchantReference.startsWith("FUND-");
    let fundraisingPayment = false;
    let stayResult = trackingId ? await settlePesapalStayPayment(trackingId, { getStatus: getPesapalTransactionStatus }) : null;
    if (!stayResult && trackingId && typeof merchantReference === "string" && merchantReference.startsWith("STAY-")) {
      await recordUnmatchedPesapalPayment({ trackingId, merchantReference });
      const recovered = await reconcileUnmatchedPesapalPayment(trackingId, { getStatus: getPesapalTransactionStatus });
      if (recovered.matched) stayResult = recovered.result;
    }
    let result = stayResult
      ? { settled: stayResult.settled, alreadyPaid: stayResult.alreadyProcessed, stayBooking: true }
      : fundraisingMerchantReference
      ? await settlePesapalFundraisingDonation({ trackingId, merchantReference, ipAddress })
      : await settlePesapalPayment(trackingId, merchantReference);
    if (fundraisingMerchantReference) fundraisingPayment = Boolean(result.handled);
    let serviceBookingPayment = false;
    let votePayment = false;
    if (!stayResult && !fundraisingPayment && !result.settled && ["Order not found", "Tracking ID is required"].includes(result.reason)) {
      const serviceResult = await reconcileServiceBookingPaymentCallback([trackingId, merchantReference].filter(Boolean));
      if (serviceResult) {
        result = serviceResult;
        serviceBookingPayment = true;
      } else {
        votePayment = true;
        result = await settlePesapalVote(trackingId);
      }
    }
    if (votePayment && !result.settled && result.reason === "Vote not found") {
      result = await settlePesapalContribution(trackingId);
    }
    if (redirect) {
      const contributionId = url.searchParams.get("contributionId");
      const paymentState = result.latePaymentNeedsReview
        ? "review"
        : result.settled || result.alreadyPaid ? "success" : "pending";
      const destination = contributionId
        ? `/study/contribution-${encodeURIComponent(contributionId)}?payment=${paymentState}`
        : fundraisingPayment
          ? `/?fundraising=payment-${paymentState}`
        : serviceBookingPayment
          ? `/services/bookings?payment=${paymentState}`
          : result.stayBooking
            ? `/rentals/bookings?payment=${paymentState}`
          : votePayment
            ? `/votes?payment=${paymentState}`
            : result.ticketPurchase
              ? `/access?payment=${paymentState}`
              : `/orders?payment=${paymentState}`;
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
