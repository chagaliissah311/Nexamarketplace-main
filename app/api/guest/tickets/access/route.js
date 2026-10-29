import { NextResponse } from "next/server";
import {
  GUEST_TICKET_ACCESS_COOKIE,
  GUEST_TICKET_ACCESS_TTL_SECONDS,
  getGuestCheckoutByToken,
} from "@/modules/orders";

export const dynamic = "force-dynamic";

export async function POST(request) {
  const body = await request.json().catch(() => null);
  const token = body?.token;
  const checkout = await getGuestCheckoutByToken(token);
  if (!checkout) return NextResponse.json({ error: "Private guest ticket link is invalid or expired" }, { status: 410 });

  const response = NextResponse.json({ success: true }, { headers: { "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" } });
  response.cookies.set(GUEST_TICKET_ACCESS_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: GUEST_TICKET_ACCESS_TTL_SECONDS,
  });
  return response;
}
