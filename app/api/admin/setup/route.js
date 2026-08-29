import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { checkRateLimit } from "@/lib/redisRateLimiter";
import { requireAdmin } from "@/lib/adminAuth";
import { provisionAdministrationUser } from "@/modules/administration";
import { createClerkClient } from "@clerk/nextjs/server";
import logger from "@/lib/logger";

const log = logger.child({ route: "/api/admin/setup" });

export const dynamic = "force-dynamic";

export async function POST(request) {
  try {
    const ip = request.headers.get("x-forwarded-for") || "global";
    const limit = await checkRateLimit(`admin-setup:${ip}`, 3, 3600000);
    if (!limit.allowed) {
      const retryAfterSeconds = Math.max(1, Math.ceil((limit.resetAt - Date.now()) / 1000));
      return NextResponse.json({ error: "Too many requests" }, { status: 429, headers: { 'Retry-After': String(retryAfterSeconds) } });
    }

    const { userId: executorId } = await auth();
    if (!executorId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const admin = await requireAdmin(request);
    if (!admin.authorized) return NextResponse.json({ error: "Forbidden: Admin privileges required" }, { status: 403 });

    const body = await request.json();
    const { userId: targetUserId } = body;
    if (!targetUserId) return NextResponse.json({ error: "userId required in request body" }, { status: 400 });

    const clerk = createClerkClient({ secretKey: process.env.CLERK_SECRET_KEY });
    let email = null, name = null, image = null;

    try {
      const clerkUser = await clerk.users.getUser(targetUserId);
      email = clerkUser.emailAddresses?.[0]?.emailAddress;
      name = `${clerkUser.firstName || ""} ${clerkUser.lastName || ""}`.trim() || null;
      image = clerkUser.imageUrl || null;
    } catch (clerkError) {
      log.error({ error: clerkError.message, targetUserId }, "Clerk user lookup failed");
      return NextResponse.json({ error: "Target Clerk user ID does not exist" }, { status: 404 });
    }

    if (!email) return NextResponse.json({ error: "Target user missing valid email on provider record" }, { status: 400 });

    const result = await provisionAdministrationUser(targetUserId, { email, name, image });
    log.info({ executorId, targetUserId }, "Admin role assigned");
    return NextResponse.json({ message: "Admin role assigned perfectly!", userId: result.id, role: result.role }, { status: 200 });
  } catch (error) {
    log.error({ error: { message: error.message, stack: error.stack } }, "Admin setup error");
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}
