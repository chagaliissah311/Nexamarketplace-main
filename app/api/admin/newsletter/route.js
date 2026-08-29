import { NextResponse } from 'next/server'
import { auth, currentUser } from '@clerk/nextjs/server'
import { findUser } from '@/modules/identity'
import { listSubscribers, removeSubscriber } from '@/modules/newsletters'

async function verifyAccess() {
  const { userId } = await auth()
  if (!userId) return { allowed: false }

  const clerkUser = await currentUser()
  const clerkEmail = clerkUser?.emailAddresses?.[0]?.emailAddress?.toLowerCase() || ''
  const adminEmail = process.env.ADMIN_EMAIL?.toLowerCase()

  if (!adminEmail) {
    throw new Error('Server misconfigured: ADMIN_EMAIL not set')
  }

  if (clerkEmail && clerkEmail === adminEmail) return { allowed: true }

  const dbUser = await findUser(userId, { select: { role: true } })

  return { allowed: dbUser?.role === 'ADMIN' }
}

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const { allowed } = await verifyAccess()
    if (!allowed) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

    const subs = await listSubscribers()
    return NextResponse.json({ subscribers: subs.map(s => s.email), count: subs.length })
  } catch (err) {
    console.error('Admin newsletter get error:', err)
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 })
  }
}

export async function DELETE(request) {
  try {
    const { allowed } = await verifyAccess()
    if (!allowed) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

    const { email } = await request.json()
    await removeSubscriber(email)

    return NextResponse.json({ ok: true })
  } catch (err) {
    console.error('Admin newsletter delete error:', err)
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 })
  }
}
