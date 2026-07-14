import { NextResponse } from 'next/server'
import prisma from '@/lib/prisma'

export async function GET(request) {
  try {
    const { searchParams } = new URL(request.url)
    const location = searchParams.get('location') || null

    const where = { isActive: true }
    if (location) {
      where.OR = [
        { address: { contains: location, mode: 'insensitive' } },
        { town: { contains: location, mode: 'insensitive' } },
        { city: { contains: location, mode: 'insensitive' } },
        { subCounty: { contains: location, mode: 'insensitive' } },
      ]
    }

    const stores = await prisma.store.findMany({
      where,
      select: { id: true, name: true, username: true, description: true, bannerImage: true, logo: true, address: true, town: true, city: true, subCounty: true }
    })
    return NextResponse.json({ stores })
  } catch (err) {
    console.error('Stores list error', err)
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 })
  }
}
