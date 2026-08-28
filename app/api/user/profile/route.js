import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { getUserProfile, updateUserPhone } from "@/modules/identity";

export const dynamic = "force-dynamic";

export async function PATCH(request) {
  try {
    const authRes = await auth();
    const userId = authRes.userId;
    if (!userId) {
      return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
    }

    const { phoneNumber } = await request.json();
    let cleaned;
    try {
      cleaned = await updateUserPhone(userId, phoneNumber);
    } catch (error) {
      if (error.message === "Valid phone number is required") {
        return NextResponse.json({ success: false, error: error.message }, { status: 400 });
      }
      throw error;
    }

    return NextResponse.json({ success: true, phoneNumber: cleaned });
  } catch (error) {
    return NextResponse.json({ success: false, error: "Failed to update profile" }, { status: 500 });
  }
}

export async function GET() {
  try {
    const authRes = await auth();
    const userId = authRes.userId;
    if (!userId) {
      return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
    }

    const user = await getUserProfile(userId);

    return NextResponse.json({ success: true, phoneNumber: user?.phoneNumber || "" });
  } catch (error) {
    return NextResponse.json({ success: false, error: "Failed to fetch profile" }, { status: 500 });
  }
}
