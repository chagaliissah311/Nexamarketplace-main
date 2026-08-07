import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import prisma from "@/lib/prisma";

export const dynamic = "force-dynamic";

export async function PATCH(request) {
  try {
    const authRes = await auth();
    const userId = authRes.userId;
    if (!userId) {
      return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
    }

    const body = await request.json();
    const { phoneNumber } = body;

    if (!phoneNumber || !/^[0-9+\- ]{9,15}$/.test(String(phoneNumber).replace(/\s/g, ""))) {
      return NextResponse.json({ success: false, error: "Valid phone number is required" }, { status: 400 });
    }

    const cleaned = String(phoneNumber).replace(/\s/g, "");
    await prisma.user.update({
      where: { id: userId },
      data: { phoneNumber: cleaned },
    });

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

    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { phoneNumber: true },
    });

    return NextResponse.json({ success: true, phoneNumber: user?.phoneNumber || "" });
  } catch (error) {
    return NextResponse.json({ success: false, error: "Failed to fetch profile" }, { status: 500 });
  }
}
