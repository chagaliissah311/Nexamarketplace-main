import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import prisma from "@/lib/prisma";
import { checkRateLimit } from "@/lib/redisRateLimiter";
import { createContribution, getContributions } from "@/modules/contributions/index.js";
import logger from "@/lib/logger";
import { sanitizeErrorMessage } from "@/lib/sanitize";

const log = logger.child({ route: "/api/contributor/contributions" });

export const dynamic = "force-dynamic";

export async function GET(request) {
  try {
    const { userId } = await auth();
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const filters = {
      status: searchParams.get("status") || undefined,
      courseCode: searchParams.get("courseCode") || undefined,
      institution: searchParams.get("institution") || undefined,
      contributorId: userId,
      search: searchParams.get("search") || undefined,
      page: searchParams.get("page") || "1",
      pageSize: searchParams.get("pageSize") || "24",
    };

    const ip = request.headers.get("x-forwarded-for") || "global";
    const limit = await checkRateLimit(`contributions:${ip}`, 120, 60000);
    if (!limit.allowed) {
      return NextResponse.json({ error: "Too many requests" }, { status: 429 });
    }

    const data = await getContributions(filters);
    const contributorIds = [...new Set(data.items.map((item) => item.contributorId).filter(Boolean))];

    let contributorProfiles = {}
    if (contributorIds.length > 0) {
      const profiles = await prisma.contributorProfile.findMany({
        where: { userId: { in: contributorIds } },
        include: { user: { select: { name: true, image: true } } },
      });
      contributorProfiles = Object.fromEntries(profiles.map((p) => [p.userId, p]))
    }

    const itemsWithContributor = data.items.map((item) => {
      const profile = contributorProfiles[item.contributorId]
      return {
        ...item,
        contributor: item.contributor ? {
          ...item.contributor,
          role: profile?.role,
          verified: profile?.verified || false,
        } : null,
      }
    })

    return NextResponse.json({ ...data, items: itemsWithContributor });
  } catch (error) {
    log.error({ err: error }, "Contributions fetch failed");
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}

export async function POST(request) {
  try {
    const { userId } = await auth();
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const ip = request.headers.get("x-forwarded-for") || "global";
    const limit = await checkRateLimit(`contrib-upload:${userId}:${ip}`, 10, 60000);
    if (!limit.allowed) {
      return NextResponse.json({ error: "Too many requests" }, { status: 429 });
    }

    const formData = await request.formData();
    const file = formData.get("file");

    if (!file || typeof file.arrayBuffer !== "function") {
      return NextResponse.json({ error: "PDF file is required" }, { status: 400 });
    }
    if (file.size > 15 * 1024 * 1024) {
      return NextResponse.json({ error: "File too large (max 15MB)" }, { status: 413 });
    }

    const data = {
      title: formData.get("title") || "",
      description: formData.get("description") || "",
      courseCode: formData.get("courseCode") || "",
      courseName: formData.get("courseName") || "",
      institution: formData.get("institution") || "",
      semester: formData.get("semester") || "",
      year: formData.get("year") || "",
      price: formData.get("price") || 0,
      isFree: formData.get("isFree") === "true",
    };

    if (!data.title) {
      return NextResponse.json({ error: "Title is required" }, { status: 400 });
    }

    const contribution = await createContribution(userId, data, file);
    log.info({ userId, contributionId: contribution.id }, "Contribution created");

    return NextResponse.json({ contribution }, { status: 201 });
  } catch (error) {
    log.error({ err: error, message: error.message, stack: error.stack }, "Contribution creation failed");
    return NextResponse.json({ error: sanitizeErrorMessage(error) }, { status: 500 });
  }
}
