import { NextResponse } from "next/server";
import logger from "@/lib/logger";
import { finalizeCompletedVotes } from "@/modules/voting/index.js";
import prisma from "@/lib/prisma";

const log = logger.child({ route: "/api/admin/finalize-completed-votes" });

export async function POST(request) {
  // Admin auth check
  const authHeader = request.headers.get("authorization");
  const adminSecret = process.env.ADMIN_SECRET;
  
  if (!adminSecret || authHeader !== `Bearer ${adminSecret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const results = await finalizeCompletedVotes(100);
    
    const succeeded = results.filter(r => r.status === "success").length;
    const failed = results.filter(r => r.status === "error").length;
    const totalVotesAdded = results
      .filter(r => r.status === "success")
      .reduce((sum, r) => sum + (r.voteCount || 0), 0);

    return NextResponse.json({
      success: true,
      message: `Finalized ${succeeded} votes (${totalVotesAdded} total votes counted)`,
      succeeded,
      failed,
      totalVotesAdded,
      results,
    });
  } catch (error) {
    log.error({ error: error.message }, "Failed to finalize completed votes");
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

export async function GET(request) {
  // Admin auth check
  const authHeader = request.headers.get("authorization");
  const adminSecret = process.env.ADMIN_SECRET;
  
  if (!adminSecret || authHeader !== `Bearer ${adminSecret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    // Find completed votes that haven't been counted
    const uncountedVotes = await prisma.vote.findMany({
      where: {
        paymentStatus: "COMPLETED",
        OR: [
          { paymentRef: null },
          { confirmedAt: null },
        ],
      },
      include: { option: true, user: { select: { name: true } } },
      orderBy: { createdAt: "desc" },
    });

    const totalVotesUncounted = uncountedVotes.length;
    const totalVoteCountToAdd = uncountedVotes.reduce((sum, v) => sum + v.voteCount, 0);
    const totalRevenueToAdd = uncountedVotes.reduce((sum, v) => sum + v.totalPrice, 0);

    return NextResponse.json({
      success: true,
      uncountedVotes: totalVotesUncounted,
      totalVoteCountToAdd,
      totalRevenueToAdd,
      votes: uncountedVotes.slice(0, 20).map((v) => ({
        id: v.id,
        userId: v.userId,
        userName: v.user?.name || "Unknown",
        optionName: v.option?.name || "Unknown",
        voteCount: v.voteCount,
        totalPrice: v.totalPrice,
        paymentRef: v.paymentRef,
        confirmedAt: v.confirmedAt,
        createdAt: v.createdAt,
      })),
      action: "POST to /api/admin/finalize-completed-votes to count these votes",
    });
  } catch (error) {
    log.error({ error: error.message }, "Failed to check uncounted votes");
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
