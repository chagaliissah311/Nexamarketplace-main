import { NextResponse } from "next/server";
import { getAvailableUnits, quoteStay } from "@/modules/stays/index.js";
import { validateStayDateRange } from "@/modules/stays/stay-limits.js";

export const dynamic = "force-dynamic";

export async function GET(request) {
  const params = new URL(request.url).searchParams;
  const unitId = params.get("unitId");
  try {
    const dates = validateStayDateRange(params.get("checkIn"), params.get("checkOut"));
    const rooms = Number.parseInt(params.get("rooms") || "1", 10);
    const quote = await quoteStay(unitId, dates.checkIn, dates.checkOut, Number.parseInt(params.get("guests") || "1", 10), undefined, rooms);
    const available = await getAvailableUnits(unitId, dates.checkIn, dates.checkOut);
    if (available < rooms) return NextResponse.json({ error: "Those dates do not have enough rooms" }, { status: 409 });
    return NextResponse.json({ ...quote, availableRooms: available });
  } catch (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }
}
