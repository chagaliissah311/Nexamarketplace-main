import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/adminAuth";
import prisma from "@/lib/prisma";
import { checkRateLimit } from "@/lib/redisRateLimiter";
import logger from "@/lib/logger";
import { sanitizeErrorMessage } from "@/lib/sanitize";

const log = logger.child({ route: "/api/admin/nominees/bulk" });

export const dynamic = "force-dynamic";

export async function POST(request) {
  const admin = await requireAdmin(request);
  if (!admin.authorized) {
    return NextResponse.json({ error: admin.reason }, { status: 401 });
  }

  try {
    const clientIp = request.headers.get("x-forwarded-for") || request.headers.get("x-real-ip") || "unknown";
    const rl = await checkRateLimit(`admin:nominees:bulk:${admin.userId}`, 5, 60_000);
    if (!rl.allowed) {
      return NextResponse.json({ error: "Too many requests" }, { status: 429 });
    }

    const contentType = request.headers.get("content-type") || "";
    if (!contentType.includes("multipart/form-data")) {
      return NextResponse.json({ error: "Content type must be multipart/form-data" }, { status: 400 });
    }

    const formData = await request.formData();
    const file = formData.get("file");
    if (!file || !(file instanceof File)) {
      return NextResponse.json({ error: "CSV file is required" }, { status: 400 });
    }

    const text = await file.text();
    const lines = text.split(/\r?\n/).filter((line) => line.trim());
    if (lines.length < 2) {
      return NextResponse.json({ error: "CSV is empty or has no data rows" }, { status: 400 });
    }

    const headers = lines[0].split(",").map((h) => h.trim().toLowerCase());
    const nameIdx = headers.indexOf("name");
    const categoryIdx = headers.indexOf("category");
    const bioIdx = headers.indexOf("bio");
    const imageUrlIdx = headers.indexOf("imageurl");
    const isActiveIdx = headers.indexOf("isactive");

    if (nameIdx === -1 || categoryIdx === -1) {
      return NextResponse.json({ error: "CSV must have 'name' and 'category' columns" }, { status: 400 });
    }

    const results = [];
    for (let i = 1; i < lines.length; i++) {
      const cols = lines[i].split(",");
      if (cols.length <= Math.max(nameIdx, categoryIdx)) continue;

      const name = cols[nameIdx]?.trim();
      const category = cols[categoryIdx]?.trim();
      if (!name || !category) continue;

      try {
        const created = await prisma.voteOption.create({
          data: {
            name,
            category,
            bio: bioIdx >= 0 ? cols[bioIdx]?.trim() || null : null,
            imageUrl: imageUrlIdx >= 0 ? cols[imageUrlIdx]?.trim() || null : null,
            isActive: isActiveIdx >= 0 ? cols[isActiveIdx]?.trim() !== "false" : true,
          },
          select: { id: true, name: true, category: true },
        });
        results.push({ row: i + 1, status: "created", data: created });
      } catch (err) {
        log.warn({ err, row: i + 1, name, category }, "Bulk nominee create failed");
        results.push({ row: i + 1, status: "error", error: err?.message || "Failed" });
      }
    }

    return NextResponse.json({ success: true, results, imported: results.filter((r) => r.status === "created").length });
  } catch (error) {
    log.error({ err: error }, "Bulk nominee upload failed");
    return NextResponse.json({ error: sanitizeErrorMessage(error) }, { status: 400 });
  }
}
