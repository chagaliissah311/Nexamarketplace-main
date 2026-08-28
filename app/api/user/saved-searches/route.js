import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { listSavedSearches, removeSavedSearch, saveSearch } from "@/modules/saved-searches";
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
    const input = await request.json();
    let savedSearch;
    try { savedSearch = await saveSearch(userId, input); }
    catch (error) {
      if (error.message === "Invalid payload parameters") return NextResponse.json({ error: error.message }, { status: 400 });
      throw error;
    }

    return NextResponse.json({ message: "Search alert registered successfully", savedSearch }, { status: 201 });
  } catch (error) {
    log.error({ err: error }, 'Saved searches tracking failure');
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}

export async function GET() {
  const { userId } = await auth();
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const savedSearches = await listSavedSearches(userId);
  return NextResponse.json({ savedSearches });
}

export async function DELETE(request) {
  const { userId } = await auth();
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const id = new URL(request.url).searchParams.get("id");
  if (!id) return NextResponse.json({ error: "id is required" }, { status: 400 });
  const deleted = await removeSavedSearch(id, userId);
  if (!deleted) return NextResponse.json({ error: "Saved search not found" }, { status: 404 });
  return NextResponse.json({ deleted: true });
}
