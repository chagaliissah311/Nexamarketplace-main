import { auth } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";
import { checkRateLimit } from "@/lib/redisRateLimiter";
import { createKycUploadUrl, uploadPrivateKycDocument } from "@/lib/kycStorage";
import { KYC_RELAY_MAX_BYTES } from "@/lib/kycUpload.shared";
import { z } from "zod";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
const kindSchema = z.enum(["id_document", "selfie", "beneficiary_proof"]);

export async function POST(request) {
  const { userId } = await auth();
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const limit = await checkRateLimit(`fundraising-kyc-upload:${userId}`, 12, 60 * 60_000, { failClosed: true });
  if (!limit.allowed) return NextResponse.json({ error: "Private upload is temporarily unavailable or rate-limited" }, { status: limit.status || 429 });
  try {
    if (request.headers.get("content-type")?.startsWith("multipart/form-data")) {
      // Bound the actual stream, not just the optional Content-Length header.
      const reader = request.body?.getReader();
      if (!reader) return NextResponse.json({ error: "Select a document" }, { status: 400 });
      const chunks = [];
      let size = 0;
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        size += value.byteLength;
        if (size > KYC_RELAY_MAX_BYTES + 64 * 1024) {
          await reader.cancel();
          return NextResponse.json({ error: "Choose a document smaller than 4 MB" }, { status: 413 });
        }
        chunks.push(value);
      }
      const multipart = new Request(request.url, { method: "POST", headers: { "Content-Type": request.headers.get("content-type") }, body: Buffer.concat(chunks) });
      const form = await multipart.formData();
      const kind = kindSchema.parse(form.get("kind"));
      const result = await uploadPrivateKycDocument(userId, kind, form.get("file"));
      return NextResponse.json(result, { headers: { "Cache-Control": "private, no-store" } });
    }
    const body = await request.json();
    const input = z.object({ kind: kindSchema, contentType: z.string(), size: z.number().int().positive() }).strict().parse(body);
    const result = await createKycUploadUrl(userId, input.kind, input.contentType, input.size);
    return NextResponse.json(result, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    const status = error.name === "ZodError" || error.message.startsWith("INVALID_") ? 400 : 503;
    return NextResponse.json({ error: status === 400 ? "Check the document type and file size" : "Private upload is temporarily unavailable" }, { status });
  }
}
