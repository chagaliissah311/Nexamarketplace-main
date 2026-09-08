import { NextResponse } from "next/server";
import { getPublicStoreByUsername } from "@/modules/stores";
import logger from "@/lib/logger";

const log = logger.child({ route: "/api/stores/[username]" });

export const dynamic = "force-dynamic";

export async function GET(request, { params }) {
  try {
    const { username } = await params;
    if (!username) return NextResponse.json({ error: "Store username is required" }, { status: 400 });

    const store = await getPublicStoreByUsername(username);
    if (!store) return NextResponse.json({ error: "Store not found" }, { status: 404 });

    return NextResponse.json({ store }, { status: 200 });
  } catch (error) {
    log.error({ err: error }, "Public store lookup failed");
    return NextResponse.json({ error: "Failed to load store" }, { status: 500 });
  }
}