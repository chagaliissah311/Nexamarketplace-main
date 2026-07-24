import { NextResponse } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import prisma from '@/lib/prisma'
import logger from '@/lib/logger'

const log = logger.child({ route: '/api/notifications/list' })

export const dynamic = 'force-dynamic';

export async function GET(request) {
  try {
    const { userId } = await auth()
    if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

    const notifications = await prisma.notification.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      take: 50,
    })

    return NextResponse.json({ notifications })
  } catch (error) {
    log.error({ error: { message: error.message, stack: error.stack } }, 'Notifications list GET error')
    return NextResponse.json({ notifications: [], error: 'Internal Server Error' }, { status: 500 })
  }
}
