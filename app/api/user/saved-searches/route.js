import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import prisma from "@/lib/prisma";
import logger from '@/lib/logger'

const log = logger.child({ route: '/api/user/saved-searches' })

export const dynamic = 'force-dynamic';

export async function POST(request) {
  try {
    const { userId } = await auth();
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { query, filters } = await request.json();

    // Verify incoming parameters exist
    if (query === undefined || !filters) {
      return NextResponse.json({ error: "Invalid payload parameters" }, { status: 400 });
    }

    const savedSearch = await prisma.savedSearch.create({
      data: {
        userId,
        query: String(query).trim(),
        filters: filters // Expecting structured map object: { category: ["DANCE"], priceMax: 4000 }
      }
    });

    return NextResponse.json({ message: "Search alert registered successfully", savedSearch }, { status: 201 });
  } catch (error) {
    log.error({ err: error }, 'Saved searches tracking failure');
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}