import { NextResponse } from 'next/server'
import prisma from '@/lib/prisma'

export const dynamic = 'force-dynamic'

export async function POST(request) {
  try {
    const { email } = await request.json()
    if (!email) return NextResponse.json({ error: 'Email required' }, { status: 400 })

    const normalized = String(email).toLowerCase().trim()
    await prisma.newsletterSubscriber.upsert({
      where: { email: normalized },
      update: {},
      create: { email: normalized }
    })

    return NextResponse.json({ ok: true })
  } catch (err) {
    console.error('Subscribe error', err)
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 })
  }
}
