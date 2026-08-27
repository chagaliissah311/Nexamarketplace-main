import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import imagekit from "@/configs/imageKit";
import logger from "@/lib/logger";

const log = logger.child({ route: "/api/store/upload" });

export const dynamic = "force-dynamic";

export async function POST(request) {
  try {
    const { userId } = await auth();
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const contentType = request.headers.get("content-type") || "";
    if (!contentType.includes("multipart/form-data")) {
      return NextResponse.json({ error: "Expected multipart/form-data" }, { status: 400 });
    }

    const formData = await request.formData();
    const file = formData.get("file");
    const folder = String(formData.get("folder") || "store").trim();

    if (!file || !(file instanceof File)) {
      return NextResponse.json({ error: "Missing file" }, { status: 400 });
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    const fileName = `${crypto.randomUUID()}-${file.name.replace(/[^a-zA-Z0-9._-]/g, "-")}`;

    const result = await imagekit.upload({
      file: buffer,
      fileName,
      folder: folder.startsWith("/") ? folder.slice(1) : folder,
      useUniqueFileName: true,
    });

    return NextResponse.json({ url: result.url, fileId: result.fileId }, { status: 200 });
  } catch (error) {
    log.error({ err: error }, "Store file upload failed");
    return NextResponse.json({ error: "Upload failed" }, { status: 500 });
  }
}
