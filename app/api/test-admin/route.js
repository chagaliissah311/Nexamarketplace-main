import prisma from "@/lib/prisma";
import { NextResponse } from "next/server";

export async function GET() {
  // Hardcoded check for testing only
  const adminEmail = process.env.ADMIN_EMAIL?.toLowerCase();
  
  const user = await prisma.user.findFirst({
    where: { email: adminEmail },
    select: { id: true, email: true, name: true }
  });

  return NextResponse.json({
    envAdminEmail: adminEmail,
    foundUser: user,
    message: user ? "Found admin in DB" : "Admin not found in DB"
  });
}