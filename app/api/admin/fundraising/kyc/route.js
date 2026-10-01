import { NextResponse } from "next/server";
import { getFundraisingKycReviewQueue, requireFundraisingAdminRole, reviewFundraisingKyc } from "@/modules/fundraising";

export const dynamic = "force-dynamic";

export async function GET(request) {
  const admin = await requireFundraisingAdminRole(request);
  if (!admin.authorized) return NextResponse.json({ error: admin.reason }, { status: admin.status || (admin.userId ? 403 : 401) });
  const status = new URL(request.url).searchParams.get("status");
  return NextResponse.json({ submissions: await getFundraisingKycReviewQueue(status) }, { headers: { "Cache-Control": "private, no-store" } });
}

export async function PATCH(request) {
  const admin = await requireFundraisingAdminRole(request);
  if (!admin.authorized) return NextResponse.json({ error: admin.reason }, { status: admin.status || (admin.userId ? 403 : 401) });
  try {
    const result = await reviewFundraisingKyc(admin.userId, await request.json());
    if (!result) return NextResponse.json({ error: "KYC submission not found" }, { status: 404 });
    return NextResponse.json({ submission: result });
  } catch (error) {
    if (error.message === "KYC_STATUS_NOT_REVIEWABLE" || error.message === "KYC_STATUS_CHANGED") return NextResponse.json({ error: error.message }, { status: 409 });
    if (error.message === "KYC_PHONE_REVIEW_REQUIRED") return NextResponse.json({ error: "Confirm the applicant's phone number before approving this KYC application" }, { status: 400 });
    if (error.name === "ZodError" || error.message.startsWith("KYC_")) return NextResponse.json({ error: "Invalid KYC review request" }, { status: 400 });
    return NextResponse.json({ error: "KYC review is temporarily unavailable" }, { status: 500 });
  }
}