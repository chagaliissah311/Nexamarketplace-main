import { getAuth, auth } from "@clerk/nextjs/server";
import prisma from "@/lib/prisma";

export const ADMIN_EMAILS = (process.env.NEXT_PUBLIC_ADMIN_EMAILS || process.env.ADMIN_EMAILS || "chagaliissah311@gmail.com")
  .split(",")
  .map((email) => email.trim().toLowerCase())
  .filter(Boolean);

export async function requireAdmin(request) {
  let userId = null;
  let sessionClaims = null;

  // FIX 1: Handle null/undefined request
  if (request && typeof request === "object") {
    // Pages Router API route or middleware — has a request object
    try {
      const authResult = getAuth(request);
      if (authResult) {
        userId = authResult.userId;
        sessionClaims = authResult.sessionClaims;
      }
    } catch (e) {
      // getAuth failed, fall through to auth()
    }
  }

  // FIX 2: App Router Server Component — no request object, use auth() instead
  if (!userId) {
    try {
      const authResult = await auth();
      if (authResult) {
        userId = authResult.userId;
        sessionClaims = authResult.sessionClaims;
      }
    } catch (e) {
      // auth() not available in this context
    }
  }

  if (!userId) {
    return { authorized: false, reason: "Unauthorized" };
  }

  const userEmail = (
    sessionClaims?.email ||
    sessionClaims?.email_addresses?.[0]?.email_address ||
    sessionClaims?.primary_email_address_id ||
    ""
  ).toLowerCase();
  const isSuperAdmin = ADMIN_EMAILS.includes(userEmail);

  if (!isSuperAdmin) {
    const dbUser = await prisma.user
      .findUnique({
        where: { id: userId },
        select: { role: true },
      })
      .catch(() => null);

    if (dbUser?.role !== "ADMIN") {
      return { authorized: false, reason: "Forbidden" };
    }
  }

  return {
    authorized: true,
    userId,
    isSuperAdmin,
  };
}

