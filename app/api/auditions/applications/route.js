import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { applyToAudition } from "@/modules/auditions";

export async function POST(request) {
  const { userId } = await auth();
  try {
    const application = await applyToAudition(await request.json(), userId || null);
    return NextResponse.json({ application }, { status: 201 });
  } catch (error) {
    const messages = {
      INVALID_APPLICATION_DETAILS: "Name and a valid email are required.",
      AUDITION_SLOT_UNAVAILABLE: "That audition time is no longer available.",
      AUDITION_SLOT_FULL: "That audition time is fully booked.",
      APPLICATIONS_CLOSED: "Applications are currently closed.",
      APPLICATIONS_NOT_OPEN: "Applications have not opened yet. Please check the opening time with the organizer.",
      AUDITION_FULL: "This audition has reached its application limit.",
      APPLICATION_ALREADY_EXISTS: "You have already applied for this audition.",
    };
    const status = ["AUDITION_SLOT_UNAVAILABLE", "AUDITION_SLOT_FULL", "APPLICATIONS_CLOSED", "APPLICATIONS_NOT_OPEN", "AUDITION_FULL", "APPLICATION_ALREADY_EXISTS"].includes(error.message) ? 409 : 400;
    return NextResponse.json({ error: messages[error.message] || "Unable to submit application" }, { status });
  }
}
