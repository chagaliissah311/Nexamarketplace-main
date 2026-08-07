import { NextResponse } from 'next/server'
import prisma from '@/lib/prisma'
import { requireAdmin } from '@/lib/adminAuth'

export const dynamic = 'force-dynamic'

export async function POST(request) {
  try {
    const { email } = await request.json()

    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return NextResponse.json({ error: 'Invalid email' }, { status: 400 })
    }

    try {
      await prisma.newsletterSubscriber.create({
        data: { email: email.toLowerCase().trim() },
      })
    } catch (err) {
      if (err.code === 'P2002') {
        return NextResponse.json({ error: 'Already subscribed' }, { status: 409 })
      }
      throw err
    }

    return NextResponse.json({ ok: true })
  } catch (err) {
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
    const subs = await prisma.newsletterSubscriber.findMany({
      orderBy: { createdAt: 'desc' },
    })
    return NextResponse.json({ subscribers: subs.map(s => ({ email: s.email, createdAt: s.createdAt })), count: subs.length })
  } catch (err) {
    console.error('Newsletter get error:', err)
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 })
  }
}
