import prisma from "@/lib/prisma";
import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/adminAuth";
import { checkRateLimit } from "@/lib/redisRateLimiter";
import logger from "@/lib/logger";
import { sanitizeErrorMessage } from "@/lib/sanitize";

const log = logger.child({ route: "/api/admin/coupons" });

export const dynamic = "force-dynamic";

export async function GET(request) {
  const admin = await requireAdmin(request);
  if (!admin.authorized) {
    return NextResponse.json({ error: admin.reason }, { status: 401 });
  }

  try {
    const coupons = await prisma.coupon.findMany({
      orderBy: { createdAt: "desc" },
    });
    return NextResponse.json({ coupons: coupons || [] });
  } catch (error) {
    log.error({ err: error }, "Coupons GET failed");
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}

export async function POST(request) {
  const admin = await requireAdmin(request);
  if (!admin.authorized) {
    return NextResponse.json({ error: admin.reason }, { status: 401 });
  }

  try {
    const rl = await checkRateLimit(`admin:coupons:${admin.userId}`, 20, 60_000);
    if (!rl.allowed) {
      return NextResponse.json({ error: "Too many requests" }, { status: 429 });
    }

    const body = await request.json();
    const { code, description, discount, forNewUser, forMember, isPublic, expiresAt } = body;

    if (!code || !discount || !expiresAt) {
      return NextResponse.json({ error: "code, discount, and expiresAt are required" }, { status: 400 });
    }

    const created = await prisma.coupon.create({
      data: {
        code: String(code).toUpperCase().trim(),
        description: description || null,
        discount: Number(discount),
        forNewUser: Boolean(forNewUser),
        forMember: Boolean(forMember),
        isPublic: Boolean(isPublic),
        expiresAt: new Date(expiresAt),
      },
    });

    return NextResponse.json({ coupon: created }, { status: 201 });
  } catch (error) {
    log.error({ err: error }, "Coupon POST failed");
    const msg = error?.code === "P2002" ? "A coupon with this code already exists" : sanitizeErrorMessage(error);
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}

export async function DELETE(request) {
  const admin = await requireAdmin(request);
  if (!admin.authorized) {
    return NextResponse.json({ error: admin.reason }, { status: 401 });
  }

  try {
    const { searchParams } = new URL(request.url);
    const code = searchParams.get("code");
    if (!code) {
      return NextResponse.json({ error: "code is required" }, { status: 400 });
    }
    await prisma.coupon.deleteMany({ where: { code: String(code).toUpperCase().trim() } });
    return NextResponse.json({ success: true });
  } catch (error) {
    log.error({ err: error }, "Coupon DELETE failed");
    return NextResponse.json({ error: sanitizeErrorMessage(error) }, { status: 400 });
  }
}