import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import prisma from "@/lib/prisma";
import { checkRateLimit } from "@/lib/redisRateLimiter";

const TYPES = ["BUYER", "VENDOR", "LANDLORD", "ENTERTAINER", "EDUCATOR", "ORGANIZER"];

export async function GET() {
  const { userId } = await auth();
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  return NextResponse.json({ verification: await prisma.verificationProfile.findUnique({ where: { userId } }) });
}

export async function POST(request) {
  const { userId } = await auth();
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const limit = await checkRateLimit(`verification:${userId}`, 5, 60 * 60_000);
  if (!limit.allowed) return NextResponse.json({ error: "Too many requests" }, { status: 429 });
  const body = await request.json();
  const profileType = String(body.profileType || "").toUpperCase();
  if (!TYPES.includes(profileType)) return NextResponse.json({ error: "Invalid profile type" }, { status: 400 });
  const metadata = { legalName: String(body.legalName || "").trim().slice(0, 150), phone: String(body.phone || "").trim().slice(0, 30), documentUrl: String(body.documentUrl || "").trim().slice(0, 2000), submittedAt: new Date().toISOString() };
  if (!metadata.legalName || !metadata.phone || !metadata.documentUrl) return NextResponse.json({ error: "Legal name, phone and verification document are required" }, { status: 400 });
  try { if (new URL(metadata.documentUrl).protocol !== "https:") throw new Error(); } catch { return NextResponse.json({ error: "Document URL must use HTTPS" }, { status: 400 }); }
  const verification = await prisma.verificationProfile.upsert({ where: { userId }, update: { profileType, identityStatus: "PENDING", metadata, verifiedAt: null, reviewedBy: null }, create: { userId, profileType, metadata } });
  return NextResponse.json({ verification }, { status: 201 });
}
