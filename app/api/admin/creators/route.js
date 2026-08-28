import { getCreatorApplicationsForAdmin, reviewCreatorApplication } from '@/modules/creators'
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
    const applications = await getCreatorApplicationsForAdmin()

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

    const updatedApp = await reviewCreatorApplication(applicationId, status, authResult.userId)

    return NextResponse.json({ application: updatedApp, message: 'Creator application updated' }, { status: 200 })
  } catch (error) {
    log.error({ err: error }, 'Creator application update failed')
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 })
  }
}
