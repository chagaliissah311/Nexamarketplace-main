import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { deleteOrganizerPhysicalTicket } from "@/modules/ticketing";

export const dynamic = "force-dynamic";

export async function DELETE(request) {
  const { userId } = await auth();
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const ticketId = new URL(request.url).searchParams.get("ticketId");
  try {
    const result = await deleteOrganizerPhysicalTicket(userId, ticketId);
    return NextResponse.json({ ok: true, ticketCode: result.ticketCode }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    if (error.message === "TICKET_NOT_FOUND") return NextResponse.json({ error: "Ticket not found." }, { status: 404 });
    if (error.message === "TICKET_NOT_PHYSICAL") return NextResponse.json({ error: "Only organizer-issued physical tickets can be deleted here." }, { status: 409 });
    if (error.message === "TICKET_CANNOT_DELETE") return NextResponse.json({ error: "This ticket has already been used or checked in and cannot be deleted." }, { status: 409 });
    if (error.message === "TICKET_INVENTORY_INCONSISTENT") return NextResponse.json({ error: "Ticket inventory needs reconciliation; no changes were made." }, { status: 409 });
    return NextResponse.json({ error: "Unable to delete this ticket." }, { status: 500 });
  }
}
