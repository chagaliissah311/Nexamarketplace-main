import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { createAuditionSchedule, getPublicAudition, updateAuditionSettings } from "@/modules/auditions";

export const dynamic = "force-dynamic";

export async function GET(request) {
  const eventId = new URL(request.url).searchParams.get("eventId");
  if (!eventId) return NextResponse.json({ error: "eventId is required" }, { status: 400 });
  return NextResponse.json({ audition: await getPublicAudition(eventId) });
}

export async function POST(request) {
  const { userId } = await auth();
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  try {
    const result = await createAuditionSchedule(userId, await request.json());
    return NextResponse.json(result, { status: 201 });
  } catch (error) {
    const status = ["EVENT_FORBIDDEN"].includes(error.message) ? 403 : ["AUDITION_EXISTS"].includes(error.message) ? 409 : 400;
    const messages = {
      EVENT_FORBIDDEN: "You can only schedule auditions for your own approved event.",
      AUDITION_EXISTS: "This event already has an audition schedule.",
      AUDITION_SLOTS_REQUIRED: "Add at least one audition time.",
      INVALID_AUDITION_SLOT: "Each audition time needs a valid end time and capacity.",
      INVALID_APPLICATION_WINDOW: "The application closing time must be after the opening time.",
      INVALID_AUDITION_EVENT: "Add a future event title, description, venue, and audition time.",
      INVALID_EVENT_START: "Choose a future event start time or audition start time.",
    };
    return NextResponse.json({ error: messages[error.message] || "Unable to create audition schedule" }, { status });
  }
}

export async function PATCH(request) {
  const { userId } = await auth();
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  try {
    const body = await request.json();
    const audition = await updateAuditionSettings(userId, body.eventId, body);
    return NextResponse.json({ audition });
  } catch (error) {
    const status = error.message === "EVENT_FORBIDDEN" ? 403 : 400;
    const messages = { EVENT_FORBIDDEN: "You can only manage your own audition.", INVALID_APPLICATION_WINDOW: "The application closing time must be after the opening time." };
    return NextResponse.json({ error: messages[error.message] || "Unable to update audition settings" }, { status });
  }
}
