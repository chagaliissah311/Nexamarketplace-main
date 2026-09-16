import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/adminAuth";
import { getAuditionApplications, updateAuditionApplication } from "@/modules/auditions";

export async function GET(request) {
  const admin = await requireAdmin(request);
  if (!admin.authorized) return NextResponse.json({ error: admin.reason }, { status: admin.userId ? 403 : 401 });
  const eventId = new URL(request.url).searchParams.get("eventId");
  return NextResponse.json({ applications: await getAuditionApplications(eventId) });
}

export async function PATCH(request) {
  const admin = await requireAdmin(request);
  if (!admin.authorized) return NextResponse.json({ error: admin.reason }, { status: admin.userId ? 403 : 401 });
  try {
    const body = await request.json();
    const application = await updateAuditionApplication(String(body.applicationId || ""), String(body.status || "").toUpperCase(), admin.userId);
    return NextResponse.json({ application });
  } catch (error) {
    const status = error.message === "APPLICATION_NOT_FOUND" ? 404 : error.message === "AUDITION_SLOT_FULL" ? 409 : 400;
    return NextResponse.json({ error: error.message || "Unable to update application" }, { status });
  }
}
