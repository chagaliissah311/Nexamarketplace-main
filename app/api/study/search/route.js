import { NextResponse } from "next/server";
import { checkRateLimit } from "@/lib/redisRateLimiter";
import { getContributions } from "@/services/contributor.service";
import prisma from "@/lib/prisma";
import logger from "@/lib/logger";

const log = logger.child({ route: "/api/study/search" });

export const dynamic = 'force-dynamic';

function normalizeInstitutionName(name) {
  return String(name || "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
}

function matchInsensitive(candidate, query) {
  if (!candidate || !query) return false
  return normalizeInstitutionName(candidate).includes(normalizeInstitutionName(query))
}

export async function GET(request) {
  try {
    const { searchParams } = new URL(request.url);
    const query = (searchParams.get("q") || "").trim();
    const courseCode = (searchParams.get("courseCode") || "").trim();
    const institution = (searchParams.get("institution") || "").trim();
    const freeOnly = searchParams.get("freeOnly") === "true";
    const page = Number(searchParams.get("page") || "1");
    const pageSize = Number(searchParams.get("pageSize") || "12");

    const ip = request.headers.get("x-forwarded-for") || "global";
    const limit = await checkRateLimit(`study-search:${ip}`, 180, 60000);
    if (!limit.allowed) {
      return NextResponse.json({ error: "Too many requests" }, { status: 429 });
    }

    let contributionsData = { items: [], page: 1, pageSize: 12, total: 0, hasMore: false }
    let courseUnits = []

    try {
      contributionsData = await getContributions({
        status: "APPROVED",
        search: query || undefined,
        courseCode: courseCode || undefined,
        institution: institution || undefined,
        isFree: freeOnly ? true : undefined,
        page: String(page),
        pageSize: "50",
      })
    } catch (error) {
      log.error({ err: error, message: error.message, stack: error.stack }, "Failed to fetch contributions for study search")
    }

    try {
      courseUnits = await prisma.courseUnit.findMany({
        where: {
          OR: query
            ? [
                { title: { contains: query, mode: "insensitive" } },
                { description: { contains: query, mode: "insensitive" } },
                { slug: { contains: query, mode: "insensitive" } },
              ]
            : undefined,
          course: {
            ...(courseCode ? { title: { contains: courseCode, mode: "insensitive" } } : {}),
            ...(institution
              ? {
                  institution: {
                    OR: [
                      { name: { contains: institution, mode: "insensitive" } },
                      { slug: { contains: institution, mode: "insensitive" } },
                    ],
                  },
                }
              : {}),
          },
        },
        include: {
          course: {
            include: {
              institution: {
                select: { id: true, name: true, slug: true },
              },
            },
          },
        },
        orderBy: { updatedAt: "desc" },
      })
    } catch (error) {
      log.error({ err: error, message: error.message, stack: error.stack }, "Failed to fetch course units for study search")
    }

    const contributionItems = (contributionsData.items || []).map((item) => ({
      id: `contribution-${item.id}`,
      title: item.title,
      description: item.description,
      courseCode: item.courseCode,
      courseName: item.courseName,
      institution: item.institution,
      semester: item.semester,
      year: item.year,
      downloads: item.downloads,
      currentVersion: item.currentVersion,
      isFree: item.isFree,
      fileUrl: item.fileUrl,
      createdAt: item.createdAt,
      source: "contribution",
      contributor: {
        name: item.contributor?.name,
        role: item.contributor?.role,
        verified: item.contributor?.verified || false,
      },
    }));

    const courseUnitItems = courseUnits.map((unit) => ({
      id: `courseunit-${unit.id}`,
      title: unit.title,
      description: unit.description,
      courseCode: unit.course?.title || null,
      courseName: unit.course?.title || null,
      institution: unit.course?.institution?.name || null,
      semester: null,
      year: null,
      downloads: 0,
      currentVersion: 1,
      isFree: true,
      fileUrl: unit.pdfUrl,
      createdAt: unit.createdAt,
      source: "courseunit",
      contributor: null,
    }));

    const merged = [...contributionItems, ...courseUnitItems];

    const filtered = merged.filter((item) => {
      if (freeOnly && item.isFree !== true) return false
      return true
    })

    const start = (Math.max(1, page) - 1) * pageSize;
    const paged = filtered.slice(start, start + pageSize);

    return NextResponse.json({
      items: paged,
      page: Math.max(1, page),
      pageSize,
      total: filtered.length,
      hasMore: start + pageSize < filtered.length,
    });
  } catch (error) {
    log.error({ err: error, message: error.message, stack: error.stack }, "Study search failed")
    return NextResponse.json({ error: error.message || "Internal Server Error" }, { status: 500 })
  }
}
