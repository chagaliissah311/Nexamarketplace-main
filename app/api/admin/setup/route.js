import prisma from "@/lib/prisma";
import { auth, createClerkClient } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";
import { checkRateLimit } from "@/lib/ratelimit";

export async function POST(request) {
  try {
    // 1. Enforce rate limiting immediately to protect against database DOS
    const ip = request.headers.get("x-forwarded-for") || "global";
    const limit = checkRateLimit(`admin-setup:${ip}`, 3, 3600000);
    if (!limit.allowed) {
      return NextResponse.json({ error: "Too many requests" }, { status: 429 });
    }

    // 2. Authenticate the executor
    const { userId: executorId } = await auth();
    if (!executorId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    // 3. Authorize the executor (Check if they are an ADMIN)
    const executorRecord = await prisma.user.findUnique({
      where: { id: executorId },
      select: { role: true }
    });

    if (!executorRecord || executorRecord.role !== "ADMIN") {
      return NextResponse.json({ error: "Forbidden: Admin privileges required" }, { status: 403 });
    }

    // 4. Parse and validate request body
    const body = await request.json();
    const { userId: targetUserId } = body;
    if (!targetUserId) {
      return NextResponse.json({ error: "userId required in request body" }, { status: 400 });
    }

    // 5. Fetch target user data from Clerk
    const clerk = createClerkClient({ secretKey: process.env.CLERK_SECRET_KEY });
    let email = null;
    let name = null;
    let image = null;
    
    try {
      const clerkUser = await clerk.users.getUser(targetUserId);
      // FIXED: Corrected the syntax error from clerkUser.emailAddresses?.?.emailAddress
      email = clerkUser.emailAddresses?.[0]?.emailAddress;
      name = `${clerkUser.firstName || ""} ${clerkUser.lastName || ""}`.trim() || null;
      image = clerkUser.imageUrl || null;
    } catch (clerkError) {
      console.error("Clerk user lookup failed:", clerkError);
      return NextResponse.json({ error: "Target Clerk user ID does not exist" }, { status: 404 });
    }

    if (!email) {
      return NextResponse.json({ error: "Target user missing valid email on provider record" }, { status: 400 });
    }

    // 6. Securely update or create the target user as ADMIN
    let result;
    try {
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
      return NextResponse.json({ error: "Failed to assign admin status inside database" }, { status: 500 });
    }

    return NextResponse.json({
      message: "Admin role assigned perfectly!",
      userId: result.id,
      role: result.role
    }, { status: 200 });

  } catch (error) {
    console.error("Setup endpoint catastrophic crash:", error);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}

