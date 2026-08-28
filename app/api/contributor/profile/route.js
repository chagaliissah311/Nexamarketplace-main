import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { checkRateLimit } from "@/lib/redisRateLimiter";
import {
  getContributorProfile,
  approveContributorApplication,
  rejectContributorApplication,
} from "@/modules/contributions/index.js";
import { isDbConnectionError } from "@/lib/prisma";
import logger from "@/lib/logger";
import { sanitizeErrorMessage } from "@/lib/sanitize";

const log = logger.child({ route: "/api/contributor/profile" });

export const dynamic = "force-dynamic";

// Serialize Decimal and Date objects for JSON response
function serializeProfile(profile) {
  if (!profile) return null;
  
  return {
    ...profile,
    commissionRate: profile.commissionRate ? Number(profile.commissionRate) : 0,
    createdAt: profile.createdAt ? profile.createdAt.toISOString() : null,
    updatedAt: profile.updatedAt ? profile.updatedAt.toISOString() : null,
    verifiedAt: profile.verifiedAt ? profile.verifiedAt.toISOString() : null,
    _meta: profile._meta ? {
      ...profile._meta,
      totalEarnings: profile._meta.totalEarnings ? Number(profile._meta.totalEarnings) : 0,
      totalRevenue: profile._meta.totalRevenue ? Number(profile._meta.totalRevenue) : 0,
      topDownloads: profile._meta.topDownloads ? profile._meta.topDownloads.map(item => ({
        ...item,
        revenue: item.revenue ? Number(item.revenue) : 0,
      })) : [],
    } : null,
  };
}

export async function GET(request) {
  try {
    const { userId } = await auth();
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const profile = await getContributorProfile(userId, false);
    const serializedProfile = serializeProfile(profile);
    return NextResponse.json({ profile: serializedProfile });
  } catch (error) {
    log.error({ err: error }, "Contributor profile fetch failed");
    const status = isDbConnectionError(error) ? 503 : 500;
    return NextResponse.json({ error: status === 503 ? "Database unavailable" : "Internal Server Error" }, { status });
  }
}

export async function POST(request) {
  try {
    const adminAuth = await (await import("@clerk/nextjs/server")).auth();
    const isAdmin = adminAuth.sessionClaims?.email === process.env.ADMIN_EMAIL;

    if (!isAdmin) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const body = await request.json();
    const { applicationId, action, reason } = body;

    if (!applicationId || !action) {
      return NextResponse.json({ error: "applicationId and action required" }, { status: 400 });
    }

    if (action === "APPROVE") {
      const profile = await approveContributorApplication(applicationId, "admin");
      return NextResponse.json({ ok: true, profile });
    }

    if (action === "REJECT") {
      const app = await rejectContributorApplication(applicationId, reason, "admin");
      return NextResponse.json({ ok: true, application: app });
    }

    return NextResponse.json({ error: "Invalid action" }, { status: 400 });
  } catch (error) {
    log.error({ err: error }, "Contributor profile update failed");
    return NextResponse.json({ error: sanitizeErrorMessage(error) }, { status: 500 });
  }
}
