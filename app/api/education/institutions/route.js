import { NextResponse } from "next/server";
import logger from "@/lib/logger";
import { getEducationInstitutions } from "@/modules/education/index.js";

const log = logger.child({ route: "/api/education/institutions" });

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const institutions = await getEducationInstitutions();
    return NextResponse.json({ institutions });
  } catch (error) {
    log.error({ err: error }, "Education institutions fetch failed");
    return NextResponse.json({ error: "Unable to load institutions" }, { status: 500 });
  }
}
