import { auth } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getAmbassadorDashboard } from "@/modules/ambassadors";
import logger from "@/lib/logger";

const log = logger.child({ route: "/api/ambassadors/dashboard" });
const querySchema = z.object({ page: z.coerce.number().int().min(1).max(100_000).default(1) });

export const dynamic = "force-dynamic";

export async function GET(request) {
  const { userId } = await auth();
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const parsed = querySchema.safeParse(Object.fromEntries(new URL(request.url).searchParams));
  if (!parsed.success) return NextResponse.json({ error: "Invalid dashboard query" }, { status: 400 });
  try {
    return NextResponse.json(await getAmbassadorDashboard(userId, parsed.data.page), {
      headers: { "Cache-Control": "private, no-store" },
    });
  } catch (error) {
    log.error({ err: error, userId }, "Ambassador dashboard query failed");
    return NextResponse.json({ error: "Unable to load ambassador dashboard" }, { status: 500 });
  }
}
