import { auth } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";
import { z } from "zod";
import {
  getOrganizerAmbassadorEvents,
  getOrganizerAmbassadorReport,
  getOrganizerCommissionExport,
  updateOrganizerEventAmbassador,
} from "@/modules/ambassadors";
import logger from "@/lib/logger";

const log = logger.child({ route: "/api/organizer/ambassadors" });
const querySchema = z.object({
  eventId: z.string().trim().min(1).max(128).optional(),
  page: z.coerce.number().int().min(1).max(100_000).default(1),
  status: z.enum(["PENDING", "APPROVED", "PAID", "REVERSED"]).optional(),
  format: z.enum(["json", "csv"]).default("json"),
  startDate: z.coerce.date().optional(),
  endDate: z.coerce.date().optional(),
}).refine((value) => !value.startDate || !value.endDate || value.startDate < value.endDate, {
  message: "Start date must precede end date",
});
const mutationSchema = z.object({
  eventId: z.string().trim().min(1).max(128),
  ambassadorId: z.string().trim().min(1).max(128),
  status: z.enum(["ACTIVE", "SUSPENDED"]),
  commissionRate: z.coerce.number().min(0).max(100).multipleOf(0.01).optional(),
});

export const dynamic = "force-dynamic";

export async function GET(request) {
  const { userId } = await auth();
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const parsed = querySchema.safeParse(Object.fromEntries(new URL(request.url).searchParams));
  if (!parsed.success) return NextResponse.json({ error: "Invalid organizer report query" }, { status: 400 });
  try {
    if (!parsed.data.eventId) {
      if (parsed.data.format !== "json" || parsed.data.status || parsed.data.startDate || parsed.data.endDate) return NextResponse.json({ error: "An event is required for this report" }, { status: 400 });
      return NextResponse.json({ events: await getOrganizerAmbassadorEvents(userId) }, {
        headers: { "Cache-Control": "private, no-store" },
      });
    }
    if (parsed.data.format === "csv") {
      const result = await getOrganizerCommissionExport(userId, parsed.data.eventId, parsed.data);
      return new NextResponse(result.csv, {
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": `attachment; filename="event-ambassadors-${Date.now()}.csv"`,
          "Cache-Control": "private, no-store",
        },
      });
    }
    return NextResponse.json(await getOrganizerAmbassadorReport(userId, parsed.data.eventId, parsed.data), {
      headers: { "Cache-Control": "private, no-store" },
    });
  } catch (error) {
    if (error.message === "EVENT_FORBIDDEN") return NextResponse.json({ error: "Event not found" }, { status: 404 });
    log.error({ err: error, userId }, "Organizer ambassador report failed");
    return NextResponse.json({ error: "Unable to load event ambassador report" }, { status: 500 });
  }
}

export async function POST(request) {
  const { userId } = await auth();
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  let body;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }
  const parsed = mutationSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "Invalid event ambassador update" }, { status: 400 });
  try {
    const result = await updateOrganizerEventAmbassador({ ...parsed.data, userId, actorId: userId });
    return NextResponse.json({ result });
  } catch (error) {
    const knownErrors = {
      EVENT_FORBIDDEN: [404, "Event not found"],
      AMBASSADOR_NOT_FOUND: [404, "Ambassador not found"],
      AMBASSADOR_NOT_ACTIVE: [409, "Approve the ambassador account before activating an event assignment"],
    };
    const known = knownErrors[error.message];
    if (known) return NextResponse.json({ error: known[1] }, { status: known[0] });
    log.error({ err: error, userId }, "Organizer ambassador update failed");
    return NextResponse.json({ error: "Unable to update event ambassador" }, { status: 500 });
  }
}
