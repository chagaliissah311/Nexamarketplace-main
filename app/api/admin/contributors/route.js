import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/adminAuth";
import { checkRateLimit } from "@/lib/redisRateLimiter";
import {
  getContributorApplications,
  approveContributorApplication,
  rejectContributorApplication,
  getContributorProfilesForAdmin,
  getContributionsForAdmin,
  updateContributionStatus,
} from "@/modules/contributions/index.js";
import logger from "@/lib/logger";
import { sanitizeErrorMessage } from "@/lib/sanitize";

const log = logger.child({ route: "/api/admin/contributors" });

export const dynamic = 'force-dynamic';

export async function GET(request) {
  try {
    const admin = await requireAdmin(request);
    if (!admin.authorized) {
      log.warn({ userId: admin.userId, reason: admin.reason }, "Unauthorized admin access attempt");
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const status = searchParams.get("status");

    let apps = [];
    try {
      apps = await getContributorApplications();
    } catch (error) {
      log.warn({ err: error }, "Contributor applications unavailable, returning empty list");
    }

    log.info({ totalApps: apps.length, status }, "Fetched contributor applications");

    const filtered = status ? apps.filter((a) => a.status === status) : apps;

    let profiles = [];
    try {
      profiles = await getContributorProfilesForAdmin();
    } catch (error) {
      log.warn({ err: error }, "Contributor profiles unavailable, returning empty list");
    }

    let contributions = [];
    try {
      contributions = await getContributionsForAdmin();
    } catch (error) {
      log.warn({ err: error }, "Contributor contributions unavailable, returning empty list");
    }

    return NextResponse.json({ applications: filtered, profiles, contributions });
  } catch (error) {
    log.error({ err: error }, "Admin contributors fetch failed");
    return NextResponse.json({ error: sanitizeErrorMessage(error) }, { status: 500 });
  }
}

export async function POST(request) {
  try {
    const admin = await requireAdmin(request);
    if (!admin.authorized) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const ip = request.headers.get("x-forwarded-for") || "global";
    const limit = await checkRateLimit(`admin-contributor:${ip}`, 20, 60000);
    if (!limit.allowed) {
      return NextResponse.json({ error: "Too many requests" }, { status: 429 });
    }

    const contentType = request.headers.get("content-type") || "";
    let applicationId = null;
    let action = null;
    let reason = null;

    if (contentType.includes("multipart/form-data")) {
      const formData = await request.formData();
      applicationId = String(formData.get("applicationId") || "").trim();
      action = String(formData.get("action") || "").trim();
      reason = String(formData.get("reason") || "").trim() || undefined;
    } else {
      const body = await request.json();
      applicationId = String(body.applicationId || "").trim();
      action = String(body.action || "").trim();
      reason = body.reason;
    }

    if (!applicationId || !action) {
      return NextResponse.json({ error: "applicationId and action are required" }, { status: 400 });
    }

    if (action === "APPROVE") {
      const profile = await approveContributorApplication(applicationId, admin.userId);
      return NextResponse.json({ ok: true, profile });
    }

    if (action === "REJECT") {
      const app = await rejectContributorApplication(applicationId, reason, admin.userId);
      return NextResponse.json({ ok: true, application: app });
    }

    return NextResponse.json({ error: "Invalid action" }, { status: 400 });
  } catch (error) {
    log.error({ err: error }, "Admin contributor action failed");
    return NextResponse.json({ error: sanitizeErrorMessage(error) }, { status: 500 });
  }
}

export async function PATCH(request) {
  try {
    const admin = await requireAdmin(request);
    if (!admin.authorized) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await request.json();
    const { contributionId, status, rejectionReason } = body;

    if (!contributionId || !status) {
      return NextResponse.json({ error: "contributionId and status required" }, { status: 400 });
    }

    const updated = await updateContributionStatus(contributionId, status, rejectionReason, admin.userId);

    return NextResponse.json({ contribution: updated });
  } catch (error) {
    log.error({ err: error }, "Admin contribution update failed");
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}
