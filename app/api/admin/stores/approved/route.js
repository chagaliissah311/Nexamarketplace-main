import { listApprovedStoreSummaries } from '@/modules/stores'
import { NextResponse } from 'next/server'
import { requireAdmin } from '@/lib/adminAuth'

export const dynamic = 'force-dynamic';

export async function GET(request) {
  const authResult = await requireAdmin(request)
  if (!authResult.authorized) return NextResponse.json({ error: authResult.reason }, { status: 401 })

  try {
    const stores = await listApprovedStoreSummaries()
    return NextResponse.json({ stores }, { status: 200 })
  } catch (err) {
    console.error('Admin approved stores fetch error', err)
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 })
  }
}
