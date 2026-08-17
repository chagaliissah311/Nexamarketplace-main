import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/adminAuth";
import logger from "@/lib/logger";
import crypto from "crypto";
import { sanitizeErrorMessage } from "@/lib/sanitize";

const log = logger.child({ route: "/api/admin/education/upload-auth" });

export const dynamic = "force-dynamic";

export async function GET(request) {
  try {
    const admin = await requireAdmin(request);
    if (!admin.authorized) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const urlEndpoint = process.env.IMAGEKIT_URL_ENDPOINT;
    const publicKey = process.env.IMAGEKIT_PUBLIC_KEY;
    const privateKey = process.env.IMAGEKIT_PRIVATE_KEY;

    if (!urlEndpoint || !publicKey || !privateKey) {
      return NextResponse.json(
        { error: "ImageKit is not configured on the server." },
        { status: 500 }
      );
    }

    const expire = Math.floor(Date.now() / 1000) + 900;
    const token = crypto.randomBytes(16).toString("hex");

    const signature = crypto
      .createHmac("SHA256", privateKey)
      .update(token + expire)
      .digest("hex");

    log.info({ expire }, "Generated ImageKit upload auth");

    return NextResponse.json(
      {
        publicKey,
        signature,
        expire,
        urlEndpoint,
        token,
      },
      { status: 200 }
    );
  } catch (error) {
    log.error({ err: error }, "Failed to generate ImageKit upload auth");
    return NextResponse.json(
      { error: sanitizeErrorMessage(error) },
      { status: 500 }
    );
  }
}
