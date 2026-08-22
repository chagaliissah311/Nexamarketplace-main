import { NextResponse } from "next/server";
import {
  createPoll,
  getPollById,
  listPolls,
  updatePollStatus,
  updatePollSchedule,
  updatePoll,
  getActivePoll,
  getActivePolls,
} from "@/services/voting.service";
import logger from "@/lib/logger";
import { requireAdmin } from "@/lib/adminAuth";

const log = logger.child({ route: "/api/votes/polls" });

export const dynamic = "force-dynamic";

function normalizePollDate(value) {
  if (typeof value !== "string" || !value.trim()) return null;
  const normalized = value.trim().replace(/T(\d{2}:\d{2}):([+-]\d{2}:\d{2})$/, "T$1:00$2");
  const date = new Date(normalized);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

export async function GET(request) {
  try {
    const { searchParams } = new URL(request.url);
    const category = searchParams.get("category") || undefined;
    const status = searchParams.get("status") || undefined;
    const page = Number(searchParams.get("page")) || 1;
    const limit = Math.min(50, Number(searchParams.get("limit")) || 20);
    const id = searchParams.get("id");
    const active = searchParams.get("active");
    const includeOptions = searchParams.get("includeOptions") === "true";

    if (id) {
      const poll = await getPollById(id);
      if (!poll) {
        return NextResponse.json({ success: false, error: "Poll not found" }, { status: 404 });
      }
      return NextResponse.json({ success: true, data: poll });
    }

    if (active === "true") {
      const poll = await getActivePoll();
      return NextResponse.json({ success: true, data: poll });
    }

    if (active === "all") {
      const polls = await getActivePolls();
      return NextResponse.json({ success: true, data: polls });
    }

    const result = await listPolls({ category, status, page, limit, includeOptions });
    return NextResponse.json({ success: true, ...result });
  } catch (error) {
    log.error({ err: error }, "GET /api/votes/polls failed");
    return NextResponse.json({ success: false, error: "Failed to fetch polls" }, { status: 500 });
  }
}

export async function POST(request) {
  try {
    const admin = await requireAdmin(request);
    if (!admin.authorized) {
      return NextResponse.json({ success: false, error: admin.reason }, { status: 403 });
    }

    const body = await request.json();
    const { title, description, category, startsAt, endsAt, optionNames = [], optionImages = [] } = body;

    if (!title || !category || !Array.isArray(optionNames) || optionNames.length < 2) {
      return NextResponse.json(
        { success: false, error: "title, category, and at least 2 optionNames are required" },
        { status: 400 }
      );
    }
    if (!startsAt || !endsAt) {
      return NextResponse.json({ success: false, error: "startsAt and endsAt are required" }, { status: 400 });
    }

    const normalizedStartsAt = normalizePollDate(startsAt);
    const normalizedEndsAt = normalizePollDate(endsAt);
    if (!normalizedStartsAt || !normalizedEndsAt) {
      return NextResponse.json({ success: false, error: "Invalid poll start or end time" }, { status: 400 });
    }

    const poll = await createPoll({
      title,
      description,
      category,
      startsAt: normalizedStartsAt,
      endsAt: normalizedEndsAt,
      optionNames,
      optionImages,
    });

    return NextResponse.json({ success: true, data: poll }, { status: 201 });
  } catch (error) {
    log.error({ err: error }, "POST /api/votes/polls failed");
    return NextResponse.json({ success: false, error: error?.message || "Failed to create poll" }, { status: 400 });
  }
}

export async function PATCH(request) {
  try {
    const admin = await requireAdmin(request);
    if (!admin.authorized) {
      return NextResponse.json({ success: false, error: admin.reason }, { status: 403 });
    }

    const body = await request.json();
    const { id, status, startsAt, endsAt, title, description, category, optionNames, optionImages } = body;

    if (!id) {
      return NextResponse.json({ success: false, error: "id is required" }, { status: 400 });
    }

    if (startsAt !== undefined || endsAt !== undefined || status) {
      const poll = await updatePollSchedule(id, { startsAt, endsAt, status });
      return NextResponse.json({ success: true, data: poll });
    }

    if (title || description || category || optionNames) {
      const poll = await updatePoll(id, {
        title,
        description,
        category,
        optionNames,
        optionImages,
      });
      return NextResponse.json({ success: true, data: poll });
    }

    if (!status) {
      return NextResponse.json({ success: false, error: "status or schedule fields are required" }, { status: 400 });
    }

    const poll = await updatePollStatus(id, status);
    return NextResponse.json({ success: true, data: poll });
  } catch (error) {
    log.error({ err: error }, "PATCH /api/votes/polls failed");
    return NextResponse.json({ success: false, error: error?.message || "Failed to update poll" }, { status: 400 });
  }
}
