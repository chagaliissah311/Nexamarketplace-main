import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { changeEventPreference, getEventPreferences } from "@/modules/entertainment";

export const dynamic = "force-dynamic";
export async function GET(request) { const { userId } = await auth(); if (!userId) return NextResponse.json({ saved: false, followed: false }); const params = new URL(request.url).searchParams; return NextResponse.json(await getEventPreferences(userId, params.get("eventId"), params.get("storeId"))); }
export async function POST(request) { try { const { userId } = await auth(); if (!userId) return NextResponse.json({ error: "Sign in to save or follow events" }, { status: 401 }); await changeEventPreference(userId, await request.json()); return NextResponse.json({ success: true }); } catch (error) { return NextResponse.json({ error: error.message }, { status: 400 }); } }
