import { NextResponse } from 'next/server'
import fs from 'fs/promises'
import path from 'path'

const DATA_PATH = path.join(process.cwd(), 'app/(public)/data/newsletter.json')

async function readSubs() {
  try {
    const raw = await fs.readFile(DATA_PATH, 'utf8')
    return JSON.parse(raw)
  } catch {
    return []
  }
}

async function writeSubs(subs) {
  await fs.writeFile(DATA_PATH, JSON.stringify(subs, null, 2))
}

export async function POST(request) {
  try {
    const { email } = await request.json()

    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return NextResponse.json({ error: 'Invalid email' }, { status: 400 })
    }

    const subs = await readSubs()
    if (subs.includes(email)) {
      return NextResponse.json({ error: 'Already subscribed' }, { status: 409 })
    }

    subs.push(email)
    await writeSubs(subs)

    return NextResponse.json({ ok: true, subscribers: subs.length })
  } catch {
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 })
  }
}

export async function GET() {
  const subs = await readSubs()
  return NextResponse.json({ subscribers: subs, count: subs.length })
}