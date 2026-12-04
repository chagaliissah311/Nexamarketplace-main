import { auth } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";
import { getPhysicalTicketMoneyReport } from "@/modules/ticketing";

export const dynamic = "force-dynamic";

export async function GET(request) {
  if (process.env.PHYSICAL_TICKETS_ENABLED !== "true") {
    return NextResponse.json({ error: "Not found." }, { status: 404 });
  }
  const { userId } = await auth();
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const eventId = new URL(request.url).searchParams.get("eventId")?.trim();
  if (!eventId || eventId.length > 128) {
    return NextResponse.json({ error: "Event not found." }, { status: 404 });
  }

  let result;
  try {
    result = await getPhysicalTicketMoneyReport(userId, eventId);
  } catch (error) {
    if (error.message === "EVENT_NOT_FOUND") {
      return NextResponse.json({ error: "Event not found." }, { status: 404 });
    }
    if (error.message === "ORGANIZER_PERMISSION_REQUIRED") {
      return NextResponse.json({ error: "Organizer permission required." }, { status: 403 });
    }
    throw error;
  }

  const report = result.batches;

  const format = new URL(request.url).searchParams.get("format");
  if (format === "csv") {
    const header = ["Batch","Tier","Price KES","Printed","Unpaid","Pending","Paid","MPesa","Cash","Used","Voided","MPesa total","Cash total","Paid total"];
    const rows = report.map((row) => [
      row.batchNumber ?? "",
      row.tierName,
      row.tierPriceKes,
      row.printed,
      row.unpaid,
      row.pending,
      row.paid,
      row.mpesaCount,
      row.cashCount,
      row.used,
      row.voided,
      row.mpesaTotalKes,
      row.cashTotalKes,
      row.paidTotalKes,
    ]);
    const escape = (value) => `"${String(value ?? "").replace(/"/g, '""')}"`;
    const csv = [header, ...rows].map((row) => row.map(escape).join(",")).join("\r\n");
    return new Response(csv, {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="physical-ticket-report-${eventId}.csv"`,
        "Cache-Control": "private, no-store",
      },
    });
  }

  return NextResponse.json(result, { headers: { "Cache-Control": "private, no-store" } });
}
