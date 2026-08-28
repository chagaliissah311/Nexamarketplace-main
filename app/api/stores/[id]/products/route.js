import prisma from '@/lib/prisma'
import { NextResponse } from 'next/server'

const PAGE_SIZE = 20

export const dynamic = 'force-dynamic'

export async function GET(request, { params }) {
  try {
    const { id } = await params || {};
    if (!id) return NextResponse.json({ error: 'Missing store id' }, { status: 400 })

    const store = await prisma.store.findUnique({
      where: { id },
      select: { status: true, isActive: true },
    });

    if (!store || store.status !== 'approved' || !store.isActive) {
      return NextResponse.json({ error: 'Store not found or not available' }, { status: 404 })
    }

    const { searchParams } = new URL(request.url)
    const cursor = searchParams.get('cursor')
    const take = Math.min(parseInt(searchParams.get('limit') || String(PAGE_SIZE), 10), 100)

    const rows = await prisma.product.findMany({
      where: {
        storeId: id,
        isAvailable: true,
        NOT: { category: "KENYAN_RENTAL_HOUSES" },
      },
      take: take + 1,
      ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
      orderBy: { createdAt: 'desc' },
      select: { id: true, name: true, price: true, mrp: true, images: true, type: true, createdAt: true }
    })

    const hasMore = rows.length > take
    if (hasMore) rows.pop()
    const nextCursor = hasMore ? rows[rows.length - 1].id : null

    return NextResponse.json({ products: rows, nextCursor, hasMore })
  } catch (error) {
    console.error('Store products API error', error)
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 })
  }
}
