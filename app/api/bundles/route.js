import { NextResponse } from "next/server";
import { listActiveBundleOffers } from "@/modules/catalog";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const bundles = await listActiveBundleOffers();

    return NextResponse.json({ bundles });
  } catch (error) {
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}
