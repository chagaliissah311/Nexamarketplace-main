import { NextResponse } from 'next/server'
import prisma from '@/lib/prisma'

export async function GET(request) {
  try {
    const stores = await prisma.store.findMany({
      where: { isActive: true },
      select: { id: true, name: true, username: true, description: true, bannerImage: true, logo: true, address: true }
    })
    return NextResponse.json({ stores })
  } catch (err) {
    console.error('Stores list error', err)
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 })
  }
}
