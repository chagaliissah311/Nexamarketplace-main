import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { GUEST_TICKET_ACCESS_COOKIE, listGuestTicketAccess } from "@/modules/orders";

export const dynamic = "force-dynamic";

export async function GET() {
  const cookieStore = await cookies();
  const token = cookieStore.get(GUEST_TICKET_ACCESS_COOKIE)?.value;
  const access = await listGuestTicketAccess(token);
  if (!access) return NextResponse.json({ error: "Private guest ticket access is invalid or expired" }, { status: 401 });
  return NextResponse.json(access, { headers: { "Cache-Control": "no-store" } });
}
