import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import prisma from "@/lib/prisma";
import { checkRateLimit } from "@/lib/redisRateLimiter";
import imagekit from "@/configs/imageKit";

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
    prisma.verificationProfile.findUnique({
      where: { userId },
      include: { auditLogs: { orderBy: { createdAt: "desc" }, take: 1, select: { toStatus: true, reason: true, createdAt: true } } },
    }),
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
  const existing = await prisma.verificationProfile.findUnique({ where: { userId }, select: { identityStatus: true } });
  if (existing?.identityStatus === "APPROVED") return NextResponse.json({ error: "This publishing account is already verified" }, { status: 409 });
  if (existing?.identityStatus === "PENDING") return NextResponse.json({ error: "Your verification is already awaiting review" }, { status: 409 });
  const documentFileId = String(body.documentFileId || "").trim().slice(0, 200);
  const documentFilePath = String(body.documentFilePath || "").trim().slice(0, 1000);
  const metadata = { legalName: String(body.legalName || "").trim().slice(0, 150), phone: String(body.phone || "").trim().slice(0, 30), documentFileId, documentFilePath, submittedAt: new Date().toISOString() };
  if (!metadata.legalName || !metadata.phone || !documentFileId || !documentFilePath) return NextResponse.json({ error: "Legal name, phone and verification document are required" }, { status: 400 });
  if (!documentFilePath.startsWith("/verification-documents/")) return NextResponse.json({ error: "Invalid verification document location" }, { status: 400 });
  try {
    const uploadedFile = await imagekit.getFileDetails(documentFileId);
    if (!uploadedFile.isPrivateFile || uploadedFile.filePath !== documentFilePath) {
      return NextResponse.json({ error: "Verification documents must be stored privately" }, { status: 400 });
    }
  } catch {
    return NextResponse.json({ error: "Unable to validate the uploaded document" }, { status: 400 });
  }
  const verification = await prisma.verificationProfile.upsert({ where: { userId }, update: { profileType, identityStatus: "PENDING", metadata, verifiedAt: null, reviewedBy: null }, create: { userId, profileType, metadata } });
  return NextResponse.json({ verification }, { status: 201 });
}
