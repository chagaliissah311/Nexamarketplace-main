import { NextResponse } from "next/server";

export const dynamic = "force-static";

export async function GET() {
  return NextResponse.json(
    {
      status: "ok",
      uptimeMs: process.uptime() * 1000,
      timestamp: new Date().toISOString(),
    },
    { status: 200 }
  );
}
