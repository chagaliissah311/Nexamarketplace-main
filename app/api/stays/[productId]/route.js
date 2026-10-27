import { NextResponse } from "next/server";
import { getStayDetailAvailability } from "@/modules/stays";

export const dynamic = "force-dynamic";

export async function GET(_request, { params }) {
  const { productId } = await params;
  const stay = await getStayDetailAvailability(productId);
  if (!stay) return NextResponse.json({ error: "Stay not found" }, { status: 404 });
  return NextResponse.json(stay);
}
