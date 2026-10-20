import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { cancelStayBooking } from "@/modules/stays/index.js";

export const dynamic = "force-dynamic";

export async function POST(_request, { params }) {
  const { userId } = await auth();
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { bookingId } = await params;
  try {
    return NextResponse.json(await cancelStayBooking({ bookingId, userId }));
  } catch (error) {
    const status = error.message === "BOOKING_NOT_FOUND" ? 404
      : error.message === "FORBIDDEN" ? 403
        : ["BOOKING_STATE_CHANGED", "PAYMENT_STATUS_UNRESOLVED"].includes(error.message) ? 409 : 400;
    return NextResponse.json({ error: error.message }, { status });
  }
}
