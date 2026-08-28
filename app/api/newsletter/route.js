import { NextResponse } from 'next/server'
import { requireAdmin } from '@/lib/adminAuth'
import { listSubscribers, subscribeOnce } from '@/modules/newsletters/index.js'

export const dynamic = 'force-dynamic'

export async function POST(request) {
  try {
    const { email } = await request.json()

    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return NextResponse.json({ error: 'Invalid email' }, { status: 400 })
    }

    await subscribeOnce(email)

    return NextResponse.json({ ok: true })
  } catch (err) {
    if (err.message === 'ALREADY_SUBSCRIBED') return NextResponse.json({ error: 'Already subscribed' }, { status: 409 })
    if (err.message === 'INVALID_EMAIL') return NextResponse.json({ error: 'Invalid email' }, { status: 400 })
    console.error('Newsletter subscription error:', err)
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 })
  }
}

export async function GET(request) {
  const admin = await requireAdmin(request)
  if (!admin.authorized) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }
  try {
    const subs = await listSubscribers()
    return NextResponse.json({ subscribers: subs.map(s => ({ email: s.email, createdAt: s.createdAt })), count: subs.length })
  } catch (err) {
    console.error('Newsletter get error:', err)
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 })
  }
}
