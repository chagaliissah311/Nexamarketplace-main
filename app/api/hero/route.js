import { NextResponse } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import prisma from '@/lib/prisma'
import fs from 'fs/promises'
import path from 'path'

const DATA_PATH = path.join(process.cwd(), 'app/(public)/data/hero.json')

export async function GET() {
  try {
    const data = await fs.readFile(DATA_PATH, 'utf8')
    return NextResponse.json(JSON.parse(data), {
      headers: { 'Cache-Control': 'public, max-age=60, stale-while-revalidate=300' }
    })
  } catch (err) {
    console.error('Failed to read hero.json:', err)
    return NextResponse.json([], { status: 500 })
  }
}

export async function POST(request) {
  const { userId } = await auth()
  if (!userId) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { role: true },
  })
  if (!user || (user.role !== 'ADMIN' && user.role !== 'VENDOR')) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }

  const body = await request.json()
  await fs.writeFile(DATA_PATH, JSON.stringify(body, null, 2))
  return NextResponse.json({ ok: true })
}