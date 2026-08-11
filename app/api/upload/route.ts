import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import imagekit from "@/configs/imageKit";

export async function POST(request: Request) {
  try {
    const { userId } = await auth();
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const formData = await request.formData();
    const file = formData.get("file") as File | null;

    if (!file || !(file instanceof File)) {
      return NextResponse.json({ error: "No file provided" }, { status: 400 });
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    const fileName = `${crypto.randomUUID()}-${file.name.replace(/\s+/g, "-")}`;

    const response = await imagekit.upload({
      file: buffer,
      fileName,
      folder: "vote-options",
    });

    const optimizedUrl = imagekit.url({
      path: response.filePath,
      transformation: [
        { quality: "auto" },
        { format: "webp" },
        { width: 800 },
      ],
    });

    return NextResponse.json({ success: true, key: response.filePath, url: optimizedUrl });
  } catch (error) {
    return NextResponse.json({ error: "Upload failed" }, { status: 500 });
  }
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const key = searchParams.get("key");

  if (!key) {
    return NextResponse.json({ error: "Missing key" }, { status: 400 });
  }

  const url = imagekit.url({ path: key, transformation: [{ quality: "auto" }, { format: "webp" }, { width: 800 }] });

  return NextResponse.redirect(url);
}
