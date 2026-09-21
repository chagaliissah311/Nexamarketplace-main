import { randomUUID } from "crypto";
import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { checkRateLimit } from "@/lib/redisRateLimiter";
import { uploadFileToR2 } from "@/lib/r2.js";
import logger from "@/lib/logger";

const MAX_VIDEO_SIZE = 15 * 1024 * 1024;
const MAX_VIDEO_DURATION_SECONDS = 30;
const ALLOWED_VIDEO_TYPES = new Set(["video/mp4", "video/webm", "video/quicktime"]);
const EXTENSION_TYPES = new Map([[".mp4", "video/mp4"], [".webm", "video/webm"], [".mov", "video/quicktime"]]);

export const dynamic = "force-dynamic";

export async function POST(request) {
  const { userId } = await auth();
  if (!userId) return NextResponse.json({ error: "Sign in before uploading a performance video." }, { status: 401 });

  const ip = request.headers.get("x-forwarded-for") || "global";
  const limit = await checkRateLimit(`audition-video:${ip}`, 10, 60 * 60 * 1000);
  if (!limit.allowed) {
    return NextResponse.json({ error: "Too many video uploads. Try again later." }, { status: 429 });
  }

  try {
    const formData = await request.formData();
    const file = formData.get("video");
    const duration = Number(formData.get("duration"));

    if (!(file instanceof File)) {
      return NextResponse.json({ error: "A performance video is required." }, { status: 400 });
    }
    const extension = file.name.slice(file.name.lastIndexOf(".")).toLowerCase();
    const contentType = ALLOWED_VIDEO_TYPES.has(file.type) ? file.type : EXTENSION_TYPES.get(extension);
    if (!contentType) {
      return NextResponse.json({ error: "Use an MP4, WebM, or MOV video." }, { status: 400 });
    }
    if (file.size > MAX_VIDEO_SIZE) {
      return NextResponse.json({ error: "The performance video must be 15 MB or smaller." }, { status: 400 });
    }
    if (!Number.isFinite(duration) || duration <= 0 || duration > MAX_VIDEO_DURATION_SECONDS) {
      return NextResponse.json({ error: "The performance video must be 30 seconds or shorter." }, { status: 400 });
    }

    const fileExtension = extension || ".mp4";
    const key = `auditions/videos/${randomUUID()}${fileExtension}`;
    await uploadFileToR2(Buffer.from(await file.arrayBuffer()), key, contentType);
    return NextResponse.json({ fileId: `r2:${key}` });
  } catch (error) {
    logger.error({ err: error, userId }, "Audition video upload failed");
    return NextResponse.json({ error: "Unable to upload performance video. Please try again." }, { status: 500 });
  }
}
