import { NextResponse } from 'next/server'
import { subscribeIdempotently } from '@/modules/newsletters/index.js'

export const dynamic = 'force-dynamic'

export async function POST(request) {
  try {
    const { email } = await request.json()
    await subscribeIdempotently(email)

    return NextResponse.json({ ok: true })
  } catch (err) {
    if (err.message === 'INVALID_EMAIL') return NextResponse.json({ error: 'Invalid email' }, { status: 400 })
    console.error('Subscribe error', err)
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 })
  }
}
