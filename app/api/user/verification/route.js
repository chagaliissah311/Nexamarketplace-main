import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { getUserVerification, getVerificationEligibility, submitVerification } from "@/modules/verification";
import { checkRateLimit } from "@/lib/redisRateLimiter";
import imagekit from "@/configs/imageKit";

export async function GET() {
  const { userId } = await auth();
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const [verification, eligibility] = await Promise.all([
    getUserVerification(userId),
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
  let verification;
  try { verification = await submitVerification(userId, { profileType, metadata }); }
  catch (error) {
    const status = error.message.includes("already") ? 409 : 403;
    return NextResponse.json({ error: error.message }, { status });
  }
  return NextResponse.json({ verification }, { status: 201 });
}
