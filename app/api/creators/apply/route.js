import { NextResponse } from 'next/server'
import prisma from '@/lib/prisma'

export async function POST(request) {
  try {
    const body = await request.json()
    const { name, email, phone, bio, portfolio, userId } = body
    if (!name || !email) return NextResponse.json({ error: 'Name and email required' }, { status: 400 })

    const app = await prisma.creatorApplication.create({
      data: {
        name,
        email: String(email).toLowerCase().trim(),
        phone,
        bio,
        portfolio: portfolio ? portfolio : null,
        userId: userId || null,
      }
    })

    return NextResponse.json({ ok: true, id: app.id })
  } catch (err) {
    console.error('Creator apply error', err)
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 })
  }
}
