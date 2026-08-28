import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { checkRateLimit } from "@/lib/redisRateLimiter";
import { createDispute, getDisputeForAdmin, getDisputeForUser, getDisputesForUser, transitionDispute } from "@/modules/disputes/index.js";
import { sanitizeErrorMessage } from "@/lib/sanitize";
import logger from "@/lib/logger";

const log = logger.child({ route: "/api/disputes" });
const CACHE_TTL = 15;

export const dynamic = "force-dynamic";

export async function GET(request) {
  try {
    const { userId } = await auth();
    if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const ip = request.headers.get("x-forwarded-for") || "global";
    const limit = await checkRateLimit(`disputes:${userId}:${ip}`, 60, 60000);
    if (!limit.allowed) return NextResponse.json({ error: "Too many requests" }, { status: 429 });

    const { searchParams } = new URL(request.url);
    const status = searchParams.get("status");

    const disputes = await getDisputesForUser(userId, status);

    log.info({ userId, count: disputes.length, status: status || "all" }, "Disputes fetched");
    return NextResponse.json({ disputes }, { headers: { "Cache-Control": `private, max-age=${CACHE_TTL}` } });
  } catch (error) {
    log.error({ error: { message: error.message, stack: error.stack } }, "Disputes GET error");
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}

export async function POST(request) {
  try {
    const { userId } = await auth();
    if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const ip = request.headers.get("x-forwarded-for") || "global";
    const limit = await checkRateLimit(`dispute:${userId}:${ip}`, 5, 60000);
    if (!limit.allowed) return NextResponse.json({ error: "Too many requests" }, { status: 429 });

    const body = await request.json();
    const { orderId, reason } = body;

    const dispute = await createDispute(orderId, userId, reason);
    log.info({ userId, orderId, disputeId: dispute.id }, "Dispute created");
    return NextResponse.json({ dispute }, { status: 201 });
  } catch (error) {
    log.error({ error: { message: error.message, stack: error.stack } }, "Dispute POST error");
    return NextResponse.json({ error: sanitizeErrorMessage(error) }, { status: 500 });
  }
}

export async function PATCH(request) {
  try {
    const { userId } = await auth();
    if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const clerkAuth = await (await import("@clerk/nextjs/server")).auth();
    const isAdmin = clerkAuth.sessionClaims?.email === process.env.ADMIN_EMAIL;

    const ip = request.headers.get("x-forwarded-for") || "global";
    const limit = await checkRateLimit(`dispute-update:${userId}:${ip}`, 20, 60000);
    if (!limit.allowed) return NextResponse.json({ error: "Too many requests" }, { status: 429 });

    const body = await request.json();
    const { disputeId, status, resolution } = body;

    const dispute = isAdmin ? await getDisputeForAdmin(disputeId) : await getDisputeForUser(disputeId, userId);

    if (!dispute) return NextResponse.json({ error: "Dispute not found" }, { status: 404 });

    const isVendor = dispute.order.store.userId === userId;
    const actorRole = isAdmin ? "admin" : isVendor ? "vendor" : "buyer";
    const updated = await transitionDispute(disputeId, status, resolution, dispute, dispute.orderId, actorRole, userId);
    log.info({ disputeId, newStatus: status, actor: userId, role: actorRole }, "Dispute updated");
    return NextResponse.json({ dispute: updated }, { status: 200 });
  } catch (error) {
    log.error({ error: { message: error.message, stack: error.stack } }, "Dispute PATCH error");
    return NextResponse.json({ error: sanitizeErrorMessage(error) }, { status: 500 });
  }
}
