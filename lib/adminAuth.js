import prisma from "@/lib/prisma";
import { auth } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";
import logger from './logger'

const log = logger.child({ module: 'adminAuth' })

export async function requireAdmin(request) {
  try {
    const { userId, sessionClaims } = await auth();
    if (!userId) {
      return { authorized: false, reason: "Unauthorized", userId: null };
    }

    const adminEmail = (process.env.ADMIN_EMAIL || "").toLowerCase();
    const claimEmail = (
      sessionClaims?.email ||
      sessionClaims?.email_address ||
      sessionClaims?.primary_email ||
      ""
    ).toLowerCase();

    const forwardedFor = request.headers.get("x-forwarded-for") || request.headers.get("x-real-ip") || "unknown";
    const userAgent = request.headers.get("user-agent") || "unknown";

    let user = null;
    try {
      user = await prisma.user.findUnique({
        where: { id: userId },
        select: { role: true },
      });
    } catch (dbAuthError) {
      log.warn({ err: dbAuthError }, 'Prisma role verification lookup failed');
    }

    const isAdminByDb = user?.role === "ADMIN";
    const isAdminByEmail = adminEmail !== "" && claimEmail === adminEmail;

    if (!isAdminByDb && !isAdminByEmail) {
      log.warn({ userId, forwardedFor, userAgent, claimEmail }, 'Admin access denied for non-admin user');
      return { authorized: false, reason: "Forbidden: Admin privileges required", userId };
    }

    return { authorized: true, userId, user };
  } catch (error) {
    log.error({ err: error }, 'Admin auth error');
    return { authorized: false, reason: "Internal Server Error", userId: null };
  }
}
