import prisma from '@/lib/prisma'
import { NextResponse } from 'next/server'
import { requireAdmin } from '@/lib/adminAuth'
import logger from '@/lib/logger'

const log = logger.child({ route: '/api/admin/creators' })

export const dynamic = 'force-dynamic';

export async function GET(request) {
  const authResult = await requireAdmin(request)
  if (!authResult.authorized) {
    return NextResponse.json({ error: authResult.reason }, { status: 401 })
  }

  try {
    const applications = await prisma.creatorApplication.findMany({
      orderBy: { createdAt: 'desc' },
      include: {
        user: { select: { id: true, name: true, email: true } }
      }
    })

    return NextResponse.json({ applications: applications || [] }, { status: 200 })
  } catch (error) {
    log.error({ err: error }, 'Creator application fetch failed')
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 })
  }
}

export async function PATCH(request) {
  const authResult = await requireAdmin(request)
  if (!authResult.authorized) {
    return NextResponse.json({ error: authResult.reason }, { status: 401 })
  }

  try {
    const body = await request.json()
    const { applicationId, status } = body

    if (!applicationId || !['approved', 'rejected', 'pending'].includes(status)) {
      return NextResponse.json({ error: 'Invalid application ID or status' }, { status: 400 })
    }

    const updatedApp = await prisma.creatorApplication.update({
      where: { id: applicationId },
      data: {
        status,
        reviewedBy: authResult.userId,
        reviewedAt: status === 'pending' ? null : new Date(),
      },
    })

    if (status === 'approved' && updatedApp.userId) {
      const user = await prisma.user.findUnique({
        where: { id: updatedApp.userId },
        select: { role: true },
      })
      if (user?.role === 'BUYER') {
        await prisma.user.update({
          where: { id: updatedApp.userId },
          data: { role: 'VENDOR' },
        })
      }
    }

    return NextResponse.json({ application: updatedApp, message: 'Creator application updated' }, { status: 200 })
  } catch (error) {
    log.error({ err: error }, 'Creator application update failed')
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 })
  }
}
