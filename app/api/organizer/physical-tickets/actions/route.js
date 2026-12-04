import { auth } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";
import { checkRateLimit } from "@/lib/redisRateLimiter";
import {
  markPhysicalTicketCashPaid,
  recheckPhysicalTicketPayment,
  voidPhysicalTicket,
  voidPhysicalTicketBatch,
} from "@/modules/ticketing";

export const dynamic = "force-dynamic";

const notFoundErrors = new Set(["TICKET_NOT_FOUND", "TICKET_BATCH_NOT_FOUND"]);
const forbiddenErrors = new Set(["TICKET_ISSUE_FORBIDDEN"]);
const conflictErrors = new Set([
  "PHYSICAL_TICKET_ATTEMPT_EXISTS",
  "PHYSICAL_TICKET_BATCH_MODE_MISMATCH",
  "PHYSICAL_TICKET_NOT_AVAILABLE",
  "PHYSICAL_TICKET_NOT_PENDING",
  "PHYSICAL_TICKET_NOT_PAY_FIRST",
  "PHYSICAL_TICKET_NOT_UNPAID",
  "PHYSICAL_TICKET_STATE_CHANGED",
  "TICKET_PAYMENT_ATTEMPT_NOT_FOUND",
  "TICKET_CANNOT_VOID",
]);

export async function POST(request) {
  if (process.env.PHYSICAL_TICKETS_ENABLED !== "true") {
    return NextResponse.json({ error: "Not found." }, { status: 404 });
  }

  const { userId } = await auth();
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const rateLimit = await checkRateLimit(`organizer-physical-ticket-action:${userId}`, 20, 60_000, { failClosed: true });
  if (!rateLimit.allowed) {
    return NextResponse.json({ error: "Too many requests." }, { status: rateLimit.status || 429 });
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }

  const action = typeof body?.action === "string" ? body.action : "";
  const ticketId = typeof body?.ticketId === "string" ? body.ticketId : "";
  const batchId = typeof body?.batchId === "string" ? body.batchId : "";
  const reason = typeof body?.reason === "string" ? body.reason.trim() : "";

  if (!["cash-paid", "recheck-payment", "void-ticket", "void-batch"].includes(action)) {
    return NextResponse.json({ error: "Invalid ticket action." }, { status: 400 });
  }
  if (["cash-paid", "recheck-payment", "void-ticket"].includes(action) && (!ticketId || ticketId.length > 128)) {
    return NextResponse.json({ error: "Ticket not found." }, { status: 404 });
  }
  if (action === "void-ticket" && (!ticketId || ticketId.length > 128)) {
    return NextResponse.json({ error: "Ticket not found." }, { status: 404 });
  }
  if (action === "void-batch" && (!batchId || batchId.length > 128)) {
    return NextResponse.json({ error: "Ticket batch not found." }, { status: 404 });
  }
  if (["void-ticket", "void-batch"].includes(action) && (!reason || reason.length > 500)) {
    return NextResponse.json({ error: "Enter a reason of 1 to 500 characters." }, { status: 400 });
  }

  try {
    const result = action === "cash-paid"
      ? await markPhysicalTicketCashPaid(userId, ticketId)
      : action === "recheck-payment"
        ? await recheckPhysicalTicketPayment(userId, ticketId)
        : action === "void-ticket"
          ? await voidPhysicalTicket(userId, ticketId, reason)
          : await voidPhysicalTicketBatch(userId, batchId, reason);
    return NextResponse.json({ ok: true, ...result }, {
      headers: { "Cache-Control": "private, no-store" },
    });
  } catch (error) {
    if (error.message === "PHYSICAL_TICKETS_DISABLED") {
      return NextResponse.json({ error: "Not found." }, { status: 404 });
    }
    if (notFoundErrors.has(error.message)) {
      return NextResponse.json({ error: "Ticket or batch not found." }, { status: 404 });
    }
    if (forbiddenErrors.has(error.message) || error.message === "TICKET_FORBIDDEN") {
      return NextResponse.json({ error: "Organizer permission required." }, { status: 403 });
    }
    if (error.message === "PHYSICAL_TICKET_VOID_REASON_REQUIRED") {
      return NextResponse.json({ error: "Enter a reason of 1 to 500 characters." }, { status: 400 });
    }
    if (conflictErrors.has(error.message)) {
      return NextResponse.json({ error: "This ticket or batch can no longer be changed in that way." }, { status: 409 });
    }
    return NextResponse.json({ error: "Unable to update this physical ticket." }, { status: 500 });
  }
}
