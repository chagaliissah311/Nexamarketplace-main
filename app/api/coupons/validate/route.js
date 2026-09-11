import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { validateCoupon } from "@/modules/coupons/index.js";

export const dynamic = "force-dynamic";

export async function POST(request) {
  try {
    const { userId } = await auth();
    if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const { code } = await request.json().catch(() => ({}));
    return NextResponse.json({ coupon: await validateCoupon(userId, code) });
  } catch (error) {
    if (error.message === "COUPON_MEMBERSHIP_UNAVAILABLE") {
      return NextResponse.json({ error: "Member-only coupons are temporarily unavailable. Please use another coupon or continue without one." }, { status: 503 });
    }
    const messages = { CODE_REQUIRED: "Coupon code is required", INVALID_COUPON: "Coupon is invalid or expired", INVALID_DISCOUNT: "Coupon discount is invalid", NEW_USERS_ONLY: "This coupon is for new users only", MEMBERS_ONLY: "This coupon is for members only" };
    if (messages[error.message]) return NextResponse.json({ error: messages[error.message] }, { status: 400 });
    return NextResponse.json({ error: "Unable to validate coupon" }, { status: 500 });
  }
}
