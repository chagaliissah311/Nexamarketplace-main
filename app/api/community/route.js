import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { createComment, listComments } from "@/modules/community/index.js";

export const dynamic = "force-dynamic";

export async function GET(request) {
  try {
    const { searchParams } = new URL(request.url);
    const targetType = (searchParams.get("targetType") || "CREATOR").slice(0, 40);
    const targetId = (searchParams.get("targetId") || "").slice(0, 128);
    const limit = Math.min(100, Math.max(1, Number(searchParams.get("limit")) || 30));

    const comments = await listComments({ targetType, targetId, limit });

    return NextResponse.json({ comments }, { headers: { "Cache-Control": "public, s-maxage=30, stale-while-revalidate=120" } });
  } catch (error) {
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}

export async function POST(request) {
  try {
    const { userId } = await auth();
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await request.json();
    const targetType = body?.targetType?.toString() || "CREATOR";
    const targetId = body?.targetId?.toString();
    const bodyText = body?.body?.toString().trim().slice(0, 2000);

    if (!targetId || !bodyText) {
      return NextResponse.json({ error: "Target and message are required" }, { status: 400 });
    }

    const comment = await createComment(userId, { targetType, targetId, body: bodyText });

    return NextResponse.json({ comment });
  } catch (error) {
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}
