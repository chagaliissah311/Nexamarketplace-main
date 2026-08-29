import { isAdministrationUserAdmin } from "@/modules/administration";
import { NextResponse } from "next/server";
import logger from './logger'

const log = logger.child({ module: 'adminAuth' })

let _clerkModule = null;
async function loadClerk() {
  if (!_clerkModule) {
    try {
      _clerkModule = await import("@clerk/nextjs/server");
    } catch (error) {
      log.error({ err: error }, 'Failed to load Clerk auth module');
      throw new Error('Clerk auth module not available');
    }
  }
  return _clerkModule;
}

export async function requireAdmin(request) {
  try {
    const { auth, currentUser } = await loadClerk();
    const { userId, sessionClaims } = await auth();
    if (!userId) {
      return { authorized: false, reason: "Unauthorized", userId: null };
    }

    const adminEmail = (process.env.ADMIN_EMAIL || "").toLowerCase();
    let claimEmail = (
      sessionClaims?.email ||
      sessionClaims?.email_address ||
      sessionClaims?.primary_email ||
      ""
    ).toLowerCase();

    if (!claimEmail) {
      try {
        const clerkUser = await currentUser();
        claimEmail = clerkUser?.emailAddresses?.[0]?.emailAddress?.toLowerCase() || "";
      } catch (e) {
        log.warn({ err: e }, 'Failed to fetch currentUser for admin email check');
      }
    }

    const forwardedFor = request.headers.get("x-forwarded-for") || request.headers.get("x-real-ip") || "unknown";
    const userAgent = request.headers.get("user-agent") || "unknown";

    let user = null;
    try {
      const isAdmin = await Promise.race([
        isAdministrationUserAdmin(userId),
        new Promise((_, reject) =>
          setTimeout(
            () => reject(new Error("Admin role lookup timed out")),
            Number(process.env.ADMIN_ROLE_LOOKUP_TIMEOUT_MS || 15000)
          )
        ),
      ]);
      user = { role: isAdmin ? "ADMIN" : null };
    } catch (dbAuthError) {
      // Do not fall back to an email allowlist when the role store is unavailable.
      // Authentication/authorization must fail closed during a database outage.
      log.error({ err: dbAuthError, userId, forwardedFor, userAgent }, 'Prisma role verification lookup failed; denying admin access');
      return { authorized: false, reason: "Admin authorization temporarily unavailable", userId };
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
