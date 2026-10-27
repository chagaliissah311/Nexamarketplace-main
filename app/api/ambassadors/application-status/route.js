import { auth } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";
import { hasAmbassadorApplication } from "@/modules/ambassadors";
import logger from "@/lib/logger";

const log = logger.child({ route: "/api/ambassadors/application-status" });
export const dynamic = "force-dynamic";

export async function GET() {
  const { userId } = await auth();
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    const hasApplication = await hasAmbassadorApplication(userId);
    return NextResponse.json(
      { hasApplication },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch (error) {
    log.error({ err: error, userId }, "Ambassador application status lookup failed");
    return NextResponse.json({ error: "Unable to check ambassador application status" }, { status: 500 });
  }
}
