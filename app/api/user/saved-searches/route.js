import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import prisma from "@/lib/prisma";
import logger from '@/lib/logger'
import { checkRateLimit } from '@/lib/redisRateLimiter'

const log = logger.child({ route: '/api/user/saved-searches' })

export const dynamic = 'force-dynamic';

export async function POST(request) {
  try {
    const { userId } = await auth();
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const ip = request.headers.get("x-forwarded-for") || "global";
    const limit = await checkRateLimit(`saved-search:${userId}:${ip}`, 20, 60000);
    if (!limit.allowed) return NextResponse.json({ error: "Too many requests" }, { status: 429 });
    const { query, filters } = await request.json();

    // Verify incoming parameters exist
    if (query === undefined || !filters || typeof filters !== "object" || Array.isArray(filters)) {
      return NextResponse.json({ error: "Invalid payload parameters" }, { status: 400 });
    }

    const savedSearch = await prisma.savedSearch.create({
      data: {
        userId,
        query: String(query).trim().slice(0, 200),
        filters: filters // Expecting structured map object: { category: ["DANCE"], priceMax: 4000 }
      }
    });

    return NextResponse.json({ message: "Search alert registered successfully", savedSearch }, { status: 201 });
  } catch (error) {
    log.error({ err: error }, 'Saved searches tracking failure');
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}

export async function GET() {
  const { userId } = await auth();
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const savedSearches = await prisma.savedSearch.findMany({
    where: { userId }, orderBy: { createdAt: "desc" }, take: 50,
  });
  return NextResponse.json({ savedSearches });
}

export async function DELETE(request) {
  const { userId } = await auth();
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const id = new URL(request.url).searchParams.get("id");
  if (!id) return NextResponse.json({ error: "id is required" }, { status: 400 });
  const result = await prisma.savedSearch.deleteMany({ where: { id, userId } });
  if (!result.count) return NextResponse.json({ error: "Saved search not found" }, { status: 404 });
  return NextResponse.json({ deleted: true });
}
