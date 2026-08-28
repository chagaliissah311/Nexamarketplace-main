import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { getUserAccessLibrary } from "@/modules/access";
import logger from "@/lib/logger";

const log = logger.child({ route: "/api/user/access" });

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const { userId } = await auth();
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    return NextResponse.json(await getUserAccessLibrary(userId));
  } catch (error) {
    log.error({ error: { message: error.message, stack: error.stack } }, "User access fetch error");
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}
