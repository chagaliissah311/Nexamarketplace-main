import prisma from "@/lib/prisma";
import { auth } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";

export async function requireAdmin(request) {
  try {
    const { userId, sessionClaims } = await auth();
    if (!userId) {
      return { authorized: false, reason: "Unauthorized" };
    }

    const adminEmail = (process.env.ADMIN_EMAIL || "").toLowerCase();
    const claimEmail = (
      sessionClaims?.email ||
      sessionClaims?.email_address ||
      sessionClaims?.primary_email ||
      ""
    ).toLowerCase();

    let user = null;
    try {
      user = await prisma.user.findUnique({
        where: { id: userId },
        select: { role: true },
      });
    } catch (dbAuthError) {
      console.error("Prisma role verification lookup failed:", dbAuthError);
    }

    const isAdminByDb = user?.role === "ADMIN";
    const isAdminByEmail = adminEmail !== "" && claimEmail === adminEmail;

    if (!isAdminByDb && !isAdminByEmail) {
      return { authorized: false, reason: "Forbidden: Admin privileges required" };
    }

    return { authorized: true, userId, user };
  } catch (error) {
    console.error("Admin auth error:", error);
    return { authorized: false, reason: "Internal Server Error" };
  }
}
