import { NextResponse } from "next/server";

export async function POST() {
  return NextResponse.json(
    { error: "This upload endpoint has been retired. Refresh the page and upload directly." },
    { status: 410, headers: { "Cache-Control": "no-store" } },
  );
}
