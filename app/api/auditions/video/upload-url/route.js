import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { PutObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { checkRateLimit } from "@/lib/redisRateLimiter";
import { r2 } from "@/lib/r2.js";
import { MAX_AUDITION_VIDEO_BYTES, MAX_AUDITION_VIDEO_SECONDS } from "@/lib/auditionVideoPolicy.js";

const ALLOWED_VIDEO_TYPES = new Set(["video/mp4", "video/webm", "video/quicktime"]);
const EXTENSION_TYPES = new Map([[".mp4", "video/mp4"], [".webm", "video/webm"], [".mov", "video/quicktime"]]);

export const dynamic = "force-dynamic";

export async function POST(request) {
  const { userId } = await auth();
  if (!userId) return NextResponse.json({ error: "Sign in before uploading a performance video." }, { status: 401 });
  const ip = request.headers.get("x-forwarded-for") || "global";
  const limit = await checkRateLimit(`audition-video:${ip}`, 10, 60 * 60 * 1000);
  if (!limit.allowed) return NextResponse.json({ error: "Too many video uploads. Try again later." }, { status: 429 });

  try {
    const body = await request.json();
    const fileName = typeof body?.fileName === "string" ? body.fileName : "performance.mp4";
    const extension = fileName.slice(fileName.lastIndexOf(".")).toLowerCase();
    const contentType = ALLOWED_VIDEO_TYPES.has(body?.contentType) ? body.contentType : EXTENSION_TYPES.get(extension);
    const size = Number(body?.size);
    const duration = Number(body?.duration);
    if (!contentType) return NextResponse.json({ error: "Use an MP4, WebM, or MOV video." }, { status: 400 });
    if (!Number.isFinite(size) || size <= 0 || size > MAX_AUDITION_VIDEO_BYTES) return NextResponse.json({ error: "The performance video must be 50 MB or smaller." }, { status: 400 });
    if (!Number.isFinite(duration) || duration <= 0 || duration > MAX_AUDITION_VIDEO_SECONDS) return NextResponse.json({ error: "The performance video must be 60 seconds or shorter." }, { status: 400 });
    if (!r2 || !process.env.R2_BUCKET_NAME) throw new Error("Cloudflare R2 is not configured");
    const safeExtension = EXTENSION_TYPES.has(extension) ? extension : ".mp4";
    const key = `auditions/videos/${randomUUID()}${safeExtension}`;
    const uploadUrl = await getSignedUrl(r2, new PutObjectCommand({ Bucket: process.env.R2_BUCKET_NAME, Key: key, ContentType: contentType }), { expiresIn: 600 });
    return NextResponse.json({ uploadUrl, contentType, fileId: `r2:${key}` });
  } catch {
    return NextResponse.json({ error: "Unable to prepare your video upload. Please try again." }, { status: 500 });
  }
}