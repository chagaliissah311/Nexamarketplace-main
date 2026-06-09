import { NextResponse } from 'next/server'
import fs from 'fs/promises'
import path from 'path'

const DATA_PATH = path.join(process.cwd(), 'app/(public)/data/homepage.json')

export async function GET() {
  try {
    const data = await fs.readFile(DATA_PATH, 'utf8')
    return NextResponse.json(JSON.parse(data), {
      headers: { 'Cache-Control': 'public, max-age=60, stale-while-revalidate=300' }
    })
  } catch (err) {
    console.error('Failed to read homepage.json:', err)
    return NextResponse.json({}, { status: 500 })
  }
}

export async function POST(request) {
  const body = await request.json()
  await fs.writeFile(DATA_PATH, JSON.stringify(body, null, 2))
  return NextResponse.json({ ok: true })
}