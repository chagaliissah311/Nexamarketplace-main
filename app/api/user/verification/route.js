import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import prisma from "@/lib/prisma";
import { checkRateLimit } from "@/lib/redisRateLimiter";

async function getVerificationEligibility(userId) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      store: { select: { storeType: true } },
      contributorProfiles: { where: { verified: true }, select: { role: true } },
    },
  });

  const allowedTypes = new Set();
  if (user?.store?.storeType === "RENTALS") {
    allowedTypes.add("LANDLORD");
  } else if (user?.store) {
    allowedTypes.add("VENDOR");
    allowedTypes.add("ENTERTAINER");
    allowedTypes.add("ORGANIZER");
  }
  for (const profile of user?.contributorProfiles || []) {
    if (["LECTURER", "CLASS_REP", "TUTOR"].includes(profile.role)) allowedTypes.add(profile.role);
  }

  return { eligible: allowedTypes.size > 0, allowedTypes: [...allowedTypes] };
}

export async function GET() {
  const { userId } = await auth();
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const [verification, eligibility] = await Promise.all([
    prisma.verificationProfile.findUnique({ where: { userId } }),
    getVerificationEligibility(userId),
  ]);
  return NextResponse.json({ verification, ...eligibility });
}

export async function POST(request) {
  const { userId } = await auth();
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const limit = await checkRateLimit(`verification:${userId}`, 5, 60 * 60_000);
  if (!limit.allowed) return NextResponse.json({ error: "Too many requests" }, { status: 429 });
  const body = await request.json();
  const profileType = String(body.profileType || "").toUpperCase();
  const eligibility = await getVerificationEligibility(userId);
  if (!eligibility.eligible) return NextResponse.json({ error: "Verification is only available to store owners and approved contributors" }, { status: 403 });
  if (!eligibility.allowedTypes.includes(profileType)) return NextResponse.json({ error: "This verification type is not available for your publishing account" }, { status: 403 });
  const metadata = { legalName: String(body.legalName || "").trim().slice(0, 150), phone: String(body.phone || "").trim().slice(0, 30), documentUrl: String(body.documentUrl || "").trim().slice(0, 2000), submittedAt: new Date().toISOString() };
  if (!metadata.legalName || !metadata.phone || !metadata.documentUrl) return NextResponse.json({ error: "Legal name, phone and verification document are required" }, { status: 400 });
  try { if (new URL(metadata.documentUrl).protocol !== "https:") throw new Error(); } catch { return NextResponse.json({ error: "Document URL must use HTTPS" }, { status: 400 }); }
  const verification = await prisma.verificationProfile.upsert({ where: { userId }, update: { profileType, identityStatus: "PENDING", metadata, verifiedAt: null, reviewedBy: null }, create: { userId, profileType, metadata } });
  return NextResponse.json({ verification }, { status: 201 });
}
