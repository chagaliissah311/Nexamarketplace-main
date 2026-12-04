import { after, NextResponse } from "next/server";
import { inngest } from "@/inngest/client";
import logger from "@/lib/logger";
import { storePhysicalTicketCallback, verifyPhysicalTicketPaymentAttempt } from "@/modules/ticketing";

export const dynamic = "force-dynamic";
const log = logger.child({ route: "/api/physical-tickets/payhero/callback" });

export async function POST(request) {
  if (process.env.PHYSICAL_TICKETS_ENABLED !== "true") {
    return NextResponse.json({ received: true }, { status: 404 });
  }

  try {
    const rawBody = await request.text();
    if (new TextEncoder().encode(rawBody).byteLength > 64 * 1024) {
      return NextResponse.json({ received: true }, { status: 200 });
    }
    const payload = JSON.parse(rawBody);
    const result = await storePhysicalTicketCallback(payload);
    if (!result.handled) {
      log.warn({ reason: "UNKNOWN_REFERENCE" }, "Ignored unknown physical ticket callback");
      return NextResponse.json({ received: true }, { status: 200 });
    }
    if (!result.alreadyPaid) {
      try {
        await inngest.send({
          name: "physical-ticket/payment.verify",
          data: { attemptId: result.attemptId },
        });
      } catch {
        log.error({ action: "enqueue_verification" }, "Unable to queue physical ticket payment verification");
      }
      after(async () => {
        try {
          const verification = await verifyPhysicalTicketPaymentAttempt(result.attemptId);
          if (!verification.settled && !verification.alreadyPaid) {
            log.warn({ action: "callback_verification", status: verification.status || "PENDING" }, "Physical ticket payment still needs reconciliation");
          }
        } catch {
          log.error({ action: "callback_verification" }, "Unable to verify physical ticket payment after callback");
        }
      });
    }
    return NextResponse.json({ received: true }, { status: 200 });
  } catch {
    log.error({ action: "callback_processing" }, "Unable to process physical ticket callback");
    return NextResponse.json({ received: true }, { status: 200 });
  }
}
