import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import imagekit from "@/configs/imageKit";

export async function GET() {
  const { userId } = await auth();
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  try {
    return NextResponse.json(
      {
        ...imagekit.getAuthenticationParameters(),
        publicKey: process.env.IMAGEKIT_PUBLIC_KEY,
        uploadEndpoint: "https://upload.imagekit.io/api/v1/files/upload",
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch {
    return NextResponse.json({ error: "Upload service is not configured" }, { status: 503 });
  }
}
