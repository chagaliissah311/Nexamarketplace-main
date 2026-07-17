import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import logger from "@/lib/logger";

const log = logger.child({ route: "/api/guides/[slug]" });

export async function GET(request, { params }) {
  try {
    const slug = String(params.slug || "").trim();
    if (!slug) {
      return NextResponse.json({ error: "Guide slug is required" }, { status: 400 });
    }

    const guide = await prisma.resource.findFirst({
      where: { tags: { has: slug } },
    });

    if (!guide) {
      return NextResponse.json({ error: "Guide not found" }, { status: 404 });
    }

    return NextResponse.json({ guide }, { status: 200 });
  } catch (error) {
    log.error({ error: { message: error?.message, stack: error?.stack } }, "Guide fetch failed");
    return NextResponse.json({ error: error?.message || "Internal Server Error" }, { status: 500 });
  }
}
