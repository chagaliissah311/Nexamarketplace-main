import { NextResponse } from 'next/server'
import { auth, currentUser } from '@clerk/nextjs/server'
import prisma from '@/lib/prisma'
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

  const dbUser = await prisma.user.findUnique({
    where: { id: userId },
    select: { role: true }
  })

  return { allowed: dbUser?.role === 'ADMIN' }
}

export async function GET() {
  const { allowed } = await verifyAccess()
  if (!allowed) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const subs = await readSubs()
  return NextResponse.json({ subscribers: subs, count: subs.length })
}

export async function DELETE(request) {
  const { allowed } = await verifyAccess()
  if (!allowed) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { email } = await request.json()
  const subs = await readSubs()
  const filtered = subs.filter(s => s !== email)
  await fs.writeFile(DATA_PATH, JSON.stringify(filtered, null, 2))

  return NextResponse.json({ ok: true })
}