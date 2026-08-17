import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { checkRateLimit } from "@/lib/redisRateLimiter";
import {
  createContributorApplication,
  getContributorApplications,
} from "@/services/contributor.service";
import logger from "@/lib/logger";
import prisma from "@/lib/prisma";
import { sanitizeErrorMessage } from "@/lib/sanitize";

const log = logger.child({ route: "/api/contributor/apply" });

export const dynamic = "force-dynamic";

export async function POST(request) {
  try {
    const { userId } = await auth();
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const ip = request.headers.get("x-forwarded-for") || "global";
    const limit = await checkRateLimit(`contributor-apply:${userId}:${ip}`, 5, 60000);
    if (!limit.allowed) {
      return NextResponse.json({ error: "Too many requests" }, { status: 429 });
    }

    const body = await request.json();
    const { role, institution, department, studentId, staffId, idNumber, idDocument } = body;

    if (!role || !["CLASS_REP", "LECTURER"].includes(role)) {
      return NextResponse.json({ error: "Invalid contributor role" }, { status: 400 });
    }

    const institutionName = String(institution || "").trim();
    if (!institutionName) {
      return NextResponse.json({ error: "Please select an institution" }, { status: 400 });
    }

    const selectedInstitution = await prisma.institution.findFirst({
      where: { name: { equals: institutionName, mode: "insensitive" } },
      select: { name: true },
    });

    if (!selectedInstitution) {
      return NextResponse.json({ error: "Select an institution from the available list" }, { status: 400 });
    }

    const app = await createContributorApplication(userId, {
      role,
      institution: selectedInstitution.name,
      department,
      studentId,
      staffId,
      idNumber,
      idDocument,
    });

    log.info({ userId, appId: app.id, role }, "Contributor application created");
    return NextResponse.json({ ok: true, id: app.id }, { status: 201 });
  } catch (error) {
    log.error({ err: error }, "Contributor application failed");
    const message = String(error?.message || "Internal Server Error");
    if (message.includes("already pending")) {
      return NextResponse.json({ error: "Application already pending", applicationStatus: "PENDING" }, { status: 409 });
    }
    if (message.includes("Already approved as contributor")) {
      return NextResponse.json({ error: "Application already approved", applicationStatus: "APPROVED" }, { status: 409 });
    }
    if (message.includes("rejected")) {
      return NextResponse.json({ error: "Application rejected", applicationStatus: "REJECTED" }, { status: 409 });
    }
    return NextResponse.json(
      { error: sanitizeErrorMessage(error) },
      { status: 500 }
    );
  }
}

export async function GET(request) {
  try {
    const adminAuth = await (await import("@clerk/nextjs/server")).auth();
    const isAdmin = adminAuth.sessionClaims?.email === process.env.ADMIN_EMAIL;

    if (!isAdmin) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const { searchParams } = new URL(request.url);
    const status = searchParams.get("status");

    const apps = await getContributorApplications();
    const filtered = status ? apps.filter((a) => a.status === status) : apps;

    return NextResponse.json({ applications: filtered });
  } catch (error) {
    log.error({ err: error }, "Contributor applications fetch failed");
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}
