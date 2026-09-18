import { NextResponse } from "next/server";
import { auth, currentUser } from "@clerk/nextjs/server";
import { applyToAudition, getMyAuditionApplications } from "@/modules/auditions";

export async function GET() {
  const { userId } = await auth();
  const headers = { "Cache-Control": "private, no-store" };
  if (!userId) return NextResponse.json({ error: "Sign in to view your auditions." }, { status: 401, headers });
  try {
    const user = await currentUser();
    const emails = (user?.emailAddresses || []).filter((email) => email.verification?.status === "verified").map((email) => email.emailAddress);
    return NextResponse.json({ applications: await getMyAuditionApplications(userId, emails) }, { headers });
  } catch {
    return NextResponse.json({ error: "Unable to load your auditions. Please try again." }, { status: 500, headers });
  }
}

export async function POST(request) {
  const { userId } = await auth();
  if (!userId) return NextResponse.json({ error: "Sign in before submitting an audition application." }, { status: 401 });
  try {
    const application = await applyToAudition(await request.json(), userId || null);
    return NextResponse.json({ application }, { status: 201 });
  } catch (error) {
    const messages = {
      INVALID_APPLICATION_DETAILS: "Name and a valid email are required.",
      INVALID_APPLICATION_VIDEO: "Upload a valid performance video before submitting.",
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
