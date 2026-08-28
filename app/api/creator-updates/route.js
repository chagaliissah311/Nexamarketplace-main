import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { getCreatorUpdates, publishCreatorUpdate } from "@/modules/creators";
import { requireAdmin } from "@/lib/adminAuth";

export const dynamic = "force-dynamic";

export async function GET(request) {
  try {
    const { searchParams } = new URL(request.url);
    const creatorId = searchParams.get("creatorId") || "";

    const updates = await getCreatorUpdates(creatorId);

    return NextResponse.json({ updates });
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
    const creatorId = body?.creatorId?.toString();
    const title = body?.title?.toString().trim();
    const bodyText = body?.body?.toString().trim();

    if (!creatorId || !title || !bodyText) {
      return NextResponse.json({ error: "Creator, title, and body are required" }, { status: 400 });
    }

    const adminResult = await requireAdmin(request);
    const result = await publishCreatorUpdate(userId, {
      creatorId, title, body: bodyText, isPinned: body?.isPinned, isAdmin: adminResult.authorized,
    });
    if (result.reason === "NOT_FOUND") return NextResponse.json({ error: "Creator not found" }, { status: 404 });
    if (result.reason === "FORBIDDEN") return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    return NextResponse.json({ update: result.update });
  } catch (error) {
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}
