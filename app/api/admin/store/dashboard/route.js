import { NextResponse } from "next/server"
import { auth } from "@clerk/nextjs/server"
import { getStoreDashboard } from "@/modules/stores"
import logger from '@/lib/logger'

const log = logger.child({ route: '/api/admin/store/dashboard' })

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const { userId } = await auth()
    if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })

    const dashboard = await getStoreDashboard(userId)
    if (!dashboard) return NextResponse.json({ error: "Store not found" }, { status: 404 })
    return NextResponse.json(dashboard)
  } catch (error) {
    log.error({ err: error }, 'Store dashboard fetch failed')
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 })
  }
}
