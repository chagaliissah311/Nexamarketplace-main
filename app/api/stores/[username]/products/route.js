import { getPublicStore, getPublicStoreByUsername } from '@/modules/stores'
import { listPublicStoreProducts } from '@/modules/catalog'
import { NextResponse } from 'next/server'

const PAGE_SIZE = 20

export const dynamic = 'force-dynamic'

export async function GET(request, { params }) {
  try {
    const { username } = await params || {};
    if (!username) return NextResponse.json({ error: 'Missing store identifier' }, { status: 400 })

    const select = { status: true, isActive: true, storeType: true };
    const store = await getPublicStore(username, { select }) || await getPublicStoreByUsername(username);
    if (!store || store.storeType === 'RENTALS') {
      return NextResponse.json({ error: 'Store not found or not available' }, { status: 404 })
    }

    const { searchParams } = new URL(request.url)
    const cursor = searchParams.get('cursor')
    const take = Math.min(parseInt(searchParams.get('limit') || String(PAGE_SIZE), 10), 100)

    return NextResponse.json(await listPublicStoreProducts(store.id, cursor, take))
  } catch (error) {
    console.error('Store products API error', error)
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 })
  }
}