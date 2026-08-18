import { NextResponse } from "next/server";
import { checkRateLimit } from "@/lib/redisRateLimiter";
import { getContributions } from "@/services/contributor.service";
import prisma from "@/lib/prisma";
import logger from "@/lib/logger";
import { sanitizeErrorMessage } from "@/lib/sanitize";

const log = logger.child({ route: "/api/study/search" });

export const dynamic = 'force-dynamic';

export async function GET(request) {
  try {
    const { searchParams } = new URL(request.url);
    const query = (searchParams.get("q") || "").trim();
    const courseCode = (searchParams.get("courseCode") || "").trim();
    const institution = (searchParams.get("institution") || "").trim();
    const freeOnly = searchParams.get("freeOnly") === "true";
    const page = Math.max(1, Number(searchParams.get("page") || "1") || 1);
    const pageSize = Math.min(Math.max(Number(searchParams.get("pageSize") || "12") || 12, 1), 50);

    const ip = request.headers.get("x-forwarded-for") || "global";
    
    try {
      const limit = await checkRateLimit(`study-search:${ip}`, 180, 60000);
      if (!limit.allowed) {
        return NextResponse.json({ error: "Too many requests" }, { status: 429 });
      }
    } catch (rateLimitError) {
      log.warn({ err: rateLimitError }, "Rate limit check failed, proceeding without rate limit");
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
        page: "1",
        pageSize: "100",
      })
      
      const totalPages = Math.ceil(contributionsData.total / contributionsData.pageSize)
      if (totalPages > 1) {
        const remainingPages = await Promise.all(
          Array.from({ length: totalPages - 1 }, (_, index) => 
            getContributions({
              status: "APPROVED",
              search: query || undefined,
              courseCode: courseCode || undefined,
              institution: institution || undefined,
              isFree: freeOnly ? true : undefined,
              page: String(index + 2),
              pageSize: "100",
            }).catch(err => {
              log.error({ err, page: index + 2 }, "Failed to fetch contributions page");
              return { items: [], page: index + 2, pageSize: 100, total: 0, hasMore: false };
            })
          )
        )
        contributionsData.items.push(...remainingPages.flatMap((result) => result.items || []))
      }
    } catch (error) {
      log.error({ err: error, message: error.message, stack: error.stack }, "Failed to fetch contributions for study search")
    }

    try {
      const courseWhere = {};
      
      if (courseCode) {
        courseWhere.title = { contains: courseCode, mode: "insensitive" };
      }
      
      if (institution) {
        courseWhere.institution = {
          OR: [
            { name: { contains: institution, mode: "insensitive" } },
            { slug: { contains: institution, mode: "insensitive" } },
          ],
        };
      }

      const courseUnitWhere = {
        ...(query && {
          OR: [
            { title: { contains: query, mode: "insensitive" } },
            { description: { contains: query, mode: "insensitive" } },
            { slug: { contains: query, mode: "insensitive" } },
          ],
        }),
        ...(Object.keys(courseWhere).length > 0 && { course: courseWhere }),
      };

      courseUnits = await prisma.courseUnit.findMany({
        where: courseUnitWhere,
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
      fileUrl: item.isFree ? item.fileUrl : null,
      downloadUrl: item.isFree ? `/api/contributor/downloads/${item.id}?download=1` : null,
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
      downloadUrl: unit.pdfUrl ? `/api/study/course-units/${unit.id}/download?download=1` : null,
      createdAt: unit.createdAt,
      source: "courseunit",
      contributor: null,
    }));

    const merged = [...contributionItems, ...courseUnitItems]
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

    const filtered = merged.filter((item) => {
      if (freeOnly && item.isFree !== true) return false
      return true
    })

    const start = (page - 1) * pageSize;
    const paged = filtered.slice(start, start + pageSize);

    return NextResponse.json({
      items: paged,
      page,
      pageSize,
      total: filtered.length,
      hasMore: start + pageSize < filtered.length,
    });
  } catch (error) {
    log.error({ err: error, message: error.message, stack: error.stack }, "Study search failed")
    return NextResponse.json({ error: sanitizeErrorMessage(error) }, { status: 500 })
  }
}
