import { NextResponse } from "next/server";
import { getVerifications, moderateVerification } from "@/modules/verification";
import { requireAdmin } from "@/lib/adminAuth";
import { invalidateCacheTag } from "@/lib/cache";
import logger from "@/lib/logger";

const log = logger.child({ route: "/api/admin/verifications" });

export async function GET(request) {
  const admin = await requireAdmin(request);
  if (!admin.authorized) return NextResponse.json({ error: admin.reason }, { status: 401 });
  try {
    const status = new URL(request.url).searchParams.get("status")?.toUpperCase();
    const verifications = await getVerifications(status);
    return NextResponse.json({ verifications });
  } catch (error) {
    log.error({ err: error }, "Verification list fetch failed");
    return NextResponse.json({ error: "Unable to load verifications" }, { status: 500 });
  }
}

export async function PATCH(request) {
  const admin = await requireAdmin(request);
  if (!admin.authorized) return NextResponse.json({ error: admin.reason }, { status: 401 });
  const body = await request.json();
  let verification;
  try { verification = await moderateVerification(body, admin.userId); }
  catch (error) { return NextResponse.json({ error: error.message }, { status: 400 }); }
  if (!verification) return NextResponse.json({ error: "Verification not found" }, { status: 404 });
  await Promise.all([
    invalidateCacheTag("products"),
    invalidateCacheTag("cache:products:keys"),
  ]);
  return NextResponse.json({ verification });
}
