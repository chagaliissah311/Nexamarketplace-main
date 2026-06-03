import { getAuth } from "@clerk/nextjs/server";
import prisma from "@/lib/prisma";

export const ADMIN_EMAILS = (process.env.NEXT_PUBLIC_ADMIN_EMAILS || process.env.ADMIN_EMAILS || "chagaliissah311@gmail.com")
  .split(",")
  .map((email) => email.trim().toLowerCase())
  .filter(Boolean);

export async function requireAdmin(request) {
  const { userId, sessionClaims } = getAuth(request);

  if (!userId) {
    return { authorized: false, reason: "Unauthorized" as const };
  }

  const userEmail =
    (sessionClaims?.email as string | undefined)?.toLowerCase() || "";

  const isSuperAdmin = ADMIN_EMAILS.includes(userEmail);

  if (!isSuperAdmin) {
    const dbUser = await prisma.user
      .findUnique({
        where: { id: userId },
        select: { role: true },
      })
      .catch(() => null);

    if (dbUser?.role !== "ADMIN") {
      return { authorized: false, reason: "Forbidden" as const };
    }
  }

  return {
    authorized: true,
    userId,
    isSuperAdmin,
  };
}

