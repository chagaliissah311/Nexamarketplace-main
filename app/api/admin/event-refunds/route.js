import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAdmin } from "@/lib/adminAuth";
import { checkRateLimit } from "@/lib/redisRateLimiter";
import { createTicketRefund, listOrderRefunds, listTicketRefundEligibleOrders, retryFailedOrderRefund, transitionOrderRefund } from "@/modules/refunds";
import logger from "@/lib/logger";

const log = logger.child({ route: "/api/admin/event-refunds" });
const querySchema = z.object({
  view: z.enum(["queue", "eligible"]).default("queue"),
  status: z.enum(["PENDING", "PROCESSING", "PROCESSED", "FAILED"]).optional(),
  page: z.coerce.number().int().min(1).max(100_000).default(1),
});
const mutationSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("request"),
    orderId: z.string().trim().min(1).max(128),
    ticketIds: z.array(z.string().trim().min(1).max(128)).min(1).max(30).optional(),
    bundleGroupId: z.string().uuid().optional(),
    reason: z.string().trim().min(5).max(500),
  }).refine((value) => Boolean(value.bundleGroupId) !== Boolean(value.ticketIds?.length), "Choose either a bundle or ordinary tickets"),
  z.object({
    action: z.literal("retry"),
    refundId: z.string().trim().min(1).max(128),
  }),
  z.object({
    action: z.literal("processing"),
    refundId: z.string().trim().min(1).max(128),
  }),
  z.object({
    action: z.literal("processed"),
    refundId: z.string().trim().min(1).max(128),
    providerReference: z.string().trim().min(3).max(128),
  }),
  z.object({
    action: z.literal("failed"),
    refundId: z.string().trim().min(1).max(128),
    reason: z.string().trim().min(8).max(500),
  }),
]);

export const dynamic = "force-dynamic";

export async function GET(request) {
  const admin = await requireAdmin(request);
  if (!admin.authorized) return NextResponse.json({ error: admin.reason }, { status: admin.userId ? 403 : 401 });
  const parsed = querySchema.safeParse(Object.fromEntries(new URL(request.url).searchParams));
  if (!parsed.success) return NextResponse.json({ error: "Invalid refund query" }, { status: 400 });
  try {
    const result = parsed.data.view === "eligible"
      ? await listTicketRefundEligibleOrders({ page: parsed.data.page })
      : await listOrderRefunds({ status: parsed.data.status, page: parsed.data.page });
    return NextResponse.json(result, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    log.error({ err: error, adminId: admin.userId }, "Admin event refunds query failed");
    return NextResponse.json({ error: "Unable to load event refunds" }, { status: 500 });
  }
}

export async function POST(request) {
  const admin = await requireAdmin(request);
  if (!admin.authorized) return NextResponse.json({ error: admin.reason }, { status: admin.userId ? 403 : 401 });
  const limit = await checkRateLimit(`admin-event-refund:${admin.userId}`, 30, 60_000, { failClosed: true });
  if (!limit.allowed) return NextResponse.json({ error: limit.status === 503 ? "Refund actions are temporarily unavailable" : "Too many refund actions" }, { status: limit.status || 429 });
  let body;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }
  const parsed = mutationSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "Invalid refund action" }, { status: 400 });
  try {
    const result = parsed.data.action === "request"
      ? await createTicketRefund({ ...parsed.data, actorId: admin.userId })
      : parsed.data.action === "retry"
        ? await retryFailedOrderRefund({ ...parsed.data, actorId: admin.userId })
        : await transitionOrderRefund({ ...parsed.data, actorId: admin.userId });
    return NextResponse.json({ result }, { status: parsed.data.action === "request" ? 201 : 200 });
  } catch (error) {
    const knownErrors = {
      ORDER_NOT_FOUND: [404, "Order not found"],
      REFUND_NOT_FOUND: [404, "Refund not found"],
      ORDER_NOT_REFUNDABLE: [409, "This order is not eligible for a refund"],
      ORDER_TICKETS_NOT_READY: [409, "Ticket issuance is incomplete; try again later"],
      BUNDLE_NOT_IN_ORDER: [400, "That bundle does not belong to this order"],
      GROUP_BUNDLE_REFUND_REQUIRES_BUNDLE_ID: [400, "Group bundles must be refunded as a complete bundle"],
      BUNDLE_REFUND_ALREADY_PENDING: [409, "A refund for this bundle is already in progress"],
      TICKET_PRICES_NOT_READY: [409, "Ticket prices are unavailable; this order cannot be safely refunded"],
      DUPLICATE_TICKETS: [400, "Select each ticket only once"],
      TICKET_NOT_IN_ORDER: [400, "One or more selected tickets do not belong to this order"],
      TICKET_NOT_REFUNDABLE: [409, "One or more selected tickets are not eligible for refund"],
      TICKET_REFUND_ALREADY_PENDING: [409, "A refund for one or more selected tickets is already in progress"],
      ORDER_REFUND_ALREADY_PENDING: [409, "A full-order refund is already in progress"],
      REFUND_AMOUNT_INVALID: [409, "The selected tickets have no refundable amount"],
      REFUND_EXCEEDS_REMAINING_BALANCE: [409, "Refund exceeds the remaining order balance"],
      FULL_REFUND_RETRY_NOT_AVAILABLE: [409, "Only failed full-order refunds can be retried here"],
      TICKET_STATE_CHANGED: [409, "Ticket state changed; refresh and retry"],
      TICKET_INVENTORY_STATE_INVALID: [409, "Ticket inventory could not be updated safely"],
      TICKET_PRODUCT_INVENTORY_INVALID: [409, "Event inventory could not be updated safely"],
      TICKET_RESTORATION_CAPACITY_CHANGED: [409, "Ticket capacity changed; refund was not marked failed"],
      TICKET_RESTORATION_STATE_CHANGED: [409, "Ticket state changed; refund was not marked failed"],
      REFUND_NOT_PENDING: [409, "Only pending refunds can be moved to processing"],
      REFUND_NOT_PROCESSING: [409, "Move the refund to processing before marking it completed"],
      REFUND_NOT_IN_PROGRESS: [409, "Only pending or processing refunds can be marked failed"],
    };
    const known = knownErrors[error.message];
    if (known) return NextResponse.json({ error: known[1] }, { status: known[0] });
    log.error({ err: error, adminId: admin.userId }, "Admin event refund action failed");
    return NextResponse.json({ error: "Unable to update event refund" }, { status: 500 });
  }
}
