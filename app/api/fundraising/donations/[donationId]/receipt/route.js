import { auth } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";
import { checkRateLimit } from "@/lib/redisRateLimiter";
import { generateFundraisingDonationReceiptPdf, getFundraisingDonationReceipt } from "@/modules/fundraising";

export const dynamic = "force-dynamic";

export async function GET(_request, { params }) {
  const { userId } = await auth();
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const limit = await checkRateLimit(`fundraising-donation-receipt:${userId}`, 30, 60_000, { failClosed: true });
  if (!limit.allowed) return NextResponse.json({ error: "Receipt service is temporarily unavailable or rate-limited" }, { status: limit.status || 429 });

  const { donationId } = await params;
  const receipt = await getFundraisingDonationReceipt(donationId, userId);
  if (!receipt) return NextResponse.json({ error: "Confirmed donation not found" }, { status: 404 });

  const pdf = generateFundraisingDonationReceiptPdf(receipt);
  return new NextResponse(pdf, {
    status: 200,
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="donation-receipt-${donationId}.pdf"`,
      "Cache-Control": "private, no-store, max-age=0",
    },
  });
}