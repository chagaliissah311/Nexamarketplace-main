import { auth } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";
import { z } from "zod";
import { ensureAuthenticatedUser } from "@/lib/ensureAuthenticatedUser";
import { applyForAmbassador, requestAmbassadorEventAssignments } from "@/modules/ambassadors";
import logger from "@/lib/logger";

const log = logger.child({ route: "/api/ambassadors/apply" });
const applicationSchema = z.object({
  displayName: z.string().trim().min(2).max(80),
  eventIds: z.array(z.string().trim().min(1).max(128)).max(20).default([]),
});
const eventRequestSchema = z.object({
  eventIds: z.array(z.string().trim().min(1).max(128)).max(20).min(1),
});

export const dynamic = "force-dynamic";

export async function POST(request) {
  const { userId } = await auth();
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  let body;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }
  const parsed = applicationSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "Invalid ambassador application" }, { status: 400 });

  try {
    await ensureAuthenticatedUser(userId);
    const application = await applyForAmbassador(userId, parsed.data);
    return NextResponse.json({ application }, { status: 201 });
  } catch (error) {
    if (error.message === "AMBASSADOR_APPLICATION_EXISTS") {
      return NextResponse.json({ error: "An ambassador application already exists for this account" }, { status: 409 });
    }
    if (error.message === "INVALID_EVENT_SELECTION") {
      return NextResponse.json({ error: "One or more selected events are unavailable" }, { status: 400 });
    }
    log.error({ err: error, userId }, "Ambassador application failed");
    return NextResponse.json({ error: "Unable to submit ambassador application" }, { status: 500 });
  }
}

export async function PATCH(request) {
  const { userId } = await auth();
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  let body;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }
  const parsed = eventRequestSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "Invalid event request" }, { status: 400 });
  try {
    const result = await requestAmbassadorEventAssignments(userId, parsed.data.eventIds);
    return NextResponse.json({ result }, { status: 201 });
  } catch (error) {
    if (error.message === "AMBASSADOR_NOT_FOUND") return NextResponse.json({ error: "Apply to become an ambassador first" }, { status: 404 });
    if (error.message === "AMBASSADOR_NOT_ACTIVE") return NextResponse.json({ error: "Only active ambassadors can request additional events" }, { status: 409 });
    if (error.message === "INVALID_EVENT_SELECTION") return NextResponse.json({ error: "One or more selected events are unavailable" }, { status: 400 });
    log.error({ err: error, userId }, "Ambassador event request failed");
    return NextResponse.json({ error: "Unable to request event approvals" }, { status: 500 });
  }
}
