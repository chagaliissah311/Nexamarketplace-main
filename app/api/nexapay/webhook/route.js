import { NextResponse } from "next/server";
import { verifyNexaPayWebhookSignature } from "@/lib/nexaPay";
import { settleNexaPayOrderWebhook } from "@/modules/payments";
import logger from "@/lib/logger";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const log = logger.child({ route: "/api/nexapay/webhook" });

export async function POST(request) {
  if (!process.env.NEXA_PAY_WEBHOOK_SECRET?.trim()) {
    return NextResponse.json({ error: "Nexus Pay webhook is not configured" }, { status: 503 });
  }

  let payload;
  try {
    payload = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid webhook payload" }, { status: 400 });
  }

  if (!verifyNexaPayWebhookSignature(payload, request.headers.get("x-webhook-signature"))) {
    return NextResponse.json({ error: "Invalid webhook signature" }, { status: 401 });
  }

  try {
    const result = await settleNexaPayOrderWebhook(payload);
    if (result.amountMismatch) {
      log.error({ checkoutRequestId: payload?.data?.checkoutRequestId }, "Nexus Pay amount did not match the order");
      return NextResponse.json({ error: "Payment amount does not match the order" }, { status: 400 });
    }
    if (!result.handled) {
      log.warn({ reason: result.reason, checkoutRequestId: payload?.data?.checkoutRequestId }, "Nexus Pay webhook did not match a pending payment");
    }
    return NextResponse.json({ received: true, ...result });
  } catch (error) {
    log.error({ err: error }, "Failed to process Nexus Pay webhook");
    return NextResponse.json({ error: "Unable to process payment webhook" }, { status: 500 });
  }
}
