import { NextResponse } from "next/server";
import logger from "@/lib/logger";
import prisma from "@/lib/prisma";

const log = logger.child({ route: "/api/education/institutions" });

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const institutions = await prisma.institution.findMany({
      select: { id: true, name: true, slug: true },
      orderBy: { name: "asc" },
    });

    return NextResponse.json({ institutions });
  } catch (error) {
    log.error({ err: error }, "Education institutions fetch failed");
    return NextResponse.json({ error: "Unable to load institutions" }, { status: 500 });
  }
}
