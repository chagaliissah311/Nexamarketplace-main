import { NextResponse } from "next/server";
import { PutObjectCommand, GetObjectCommand } from "@aws-sdk/client-s3";
import { r2 } from "@/lib/r2";

export async function POST(request: Request) {
  const formData = await request.formData();
  const file = formData.get("file") as File;

  if (!file || !(file instanceof File)) {
    return NextResponse.json({ error: "No file provided" }, { status: 400 });
  }

  const buffer = await file.arrayBuffer();
  const key = file.name;

  await r2.send(
    new PutObjectCommand({
      Bucket: process.env.R2_BUCKET_NAME!,
      Key: key,
      Body: Buffer.from(buffer),
      ContentType: file.type || "application/pdf",
    })
  );

  return NextResponse.json({ success: true, key });
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const key = searchParams.get("key");

  if (!key) {
    return NextResponse.json({ error: "Missing key" }, { status: 400 });
  }

  const response = await r2.send(
    new GetObjectCommand({
      Bucket: process.env.R2_BUCKET_NAME!,
      Key: key,
    })
  );

  const chunks: Uint8Array[] = [];
  if (response.Body) {
    for await (const chunk of response.Body as ReadableStream<Uint8Array>) {
      chunks.push(chunk);
    }
  }
  const body = Buffer.concat(chunks.map((c) => Buffer.from(c)));

  return new Response(body, {
    headers: {
      "Content-Type": response.ContentType || "application/octet-stream",
    },
  });
}
