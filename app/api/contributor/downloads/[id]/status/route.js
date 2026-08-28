import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { getContributionPaymentStatus } from "@/modules/contributions/index.js";

export const dynamic = "force-dynamic";

export async function GET(request, { params }) {
  const { userId } = await auth();
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id } = await params;
  return NextResponse.json(await getContributionPaymentStatus(id, userId));
}
