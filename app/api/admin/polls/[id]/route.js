import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/adminAuth";
import { deletePoll } from "@/modules/voting";
import logger from "@/lib/logger";
import { sanitizeErrorMessage } from "@/lib/sanitize";

const log = logger.child({ route: "/api/admin/polls/[id]" });

export const dynamic = "force-dynamic";

export async function DELETE(request, { params }) {
  const admin = await requireAdmin(request);
  if (!admin.authorized) {
    return NextResponse.json({ error: admin.reason }, { status: 401 });
  }

  try {
    const { id } = await params;
    if (!id) {
      return NextResponse.json({ error: "Poll ID is required" }, { status: 400 });
    }

    const poll = await deletePoll(id);

    if (!poll) {
      return NextResponse.json({ error: "Poll not found" }, { status: 404 });
    }

    log.info({ pollId: id, adminId: admin.userId }, "Poll deleted");

    return NextResponse.json({ success: true, message: "Poll and its options deleted" });
  } catch (error) {
    log.error({ err: error }, "Poll DELETE failed");
    return NextResponse.json({ error: sanitizeErrorMessage(error) }, { status: 500 });
  }
}
