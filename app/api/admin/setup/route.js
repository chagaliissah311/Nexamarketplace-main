import prisma from "@/lib/prisma";
import { NextResponse } from "next/server";
import { getAuth } from "@clerk/nextjs/server";
import { createClerkClient } from "@clerk/clerk-sdk-node";

export async function POST(request) {
  try {
    const { userId } = await getAuth(request);
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await request.json();
    const { userId: targetUserId } = body;

    if (!targetUserId) {
      return NextResponse.json({ error: "userId required" }, { status: 400 });
    }

    const clerk = createClerkClient({ secretKey: process.env.CLERK_SECRET_KEY });
    
    // No hardcoded profile data - Clerk user info required for production
    let email = null;
    let name = null;
    let image = null;
    
    try {
      const clerkUser = await clerk.users.getUser(targetUserId);
      
      // Pull dynamic data from Clerk
      email = clerkUser.emailAddresses?.[0]?.emailAddress;
      name = `${clerkUser.firstName || ""} ${clerkUser.lastName || ""}`.trim() || null;
      image = clerkUser.imageUrl || null;
    } catch (clerkError) {
      console.error("Clerk user lookup failed:", clerkError);
      return NextResponse.json({ error: "Failed to verify Clerk user" }, { status: 400 });
    }

    if (!email) {
      return NextResponse.json({ error: "Target user must have a valid email address" }, { status: 400 });
    }

    let result;
    try {
      // Safely upsert straight into your PostgreSQL instance
      result = await prisma.user.upsert({
        where: { id: targetUserId },
        update: { role: "ADMIN" },
        create: {
          id: targetUserId,
          email: email.toLowerCase(),
          name: name,
          image: image,
          role: "ADMIN"
        }
      });
    } catch (updateError) {
      console.error("Admin setup database error:", updateError);
      return NextResponse.json({ error: "Failed to assign admin role in database" }, { status: 500 });
    }

    return NextResponse.json({
      message: "Admin role assigned successfully",
      userId: result.id,
      role: result.role
    }, { status: 200 });

  } catch (error) {
    console.error("Setup error:", error);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}

