import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { addOrganizerCampaign, addOrganizerPromoCode, editOrganizerEvent, getOrganizerDashboard, manageOrganizerTier } from "@/modules/entertainment";

export const dynamic = "force-dynamic";
export async function GET() { const { userId } = await auth(); if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 }); return NextResponse.json(await getOrganizerDashboard(userId), { headers: { "Cache-Control": "no-store" } }); }
export async function POST(request) { try { const { userId } = await auth(); if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 }); const body = await request.json(); let result; if (body.kind === "promo") result = await addOrganizerPromoCode(userId, body); else if (body.kind === "event") result = await editOrganizerEvent(userId, body.eventId, body); else if (body.kind === "tier") result = await manageOrganizerTier(userId, body); else result = await addOrganizerCampaign(userId, body); return NextResponse.json({ result }, { status: 201 }); } catch (error) { const status = error.message === "EVENT_FORBIDDEN" ? 403 : 400; return NextResponse.json({ error: error.message }, { status }); } }
