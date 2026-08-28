import { NextResponse } from 'next/server'
import { listPublicMarketplaceStores } from '@/modules/stores'
import { checkRateLimit } from '@/lib/redisRateLimiter'

export const dynamic = 'force-dynamic'

export async function GET(request) {
  try {
    const { searchParams } = new URL(request.url)
    const location = (searchParams.get('location') || '').trim()
    const safeLocation = location.length > 80 ? location.slice(0, 80) : location

    if (safeLocation.length > 80) {
      return NextResponse.json({ error: 'Invalid location' }, { status: 400 })
    }

    const ip = request.headers.get('x-forwarded-for') || request.headers.get('x-real-ip') || 'global'
    const limit = await checkRateLimit(`stores:${ip}`, 60, 60000)
    if (!limit.allowed) {
      const retryAfterSeconds = Math.max(1, Math.ceil((limit.resetAt - Date.now()) / 1000))
      return NextResponse.json({ error: 'Too many requests', retryAfter: limit.resetAt }, { status: 429, headers: { 'Retry-After': String(retryAfterSeconds) } })
    }

    const stores = await listPublicMarketplaceStores(safeLocation)
    return NextResponse.json({ stores }, {
      headers: safeLocation
        ? { 'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=300' }
        : { 'Cache-Control': 'public, s-maxage=300, stale-while-revalidate=600' },
    })
  } catch (err) {
    console.error('Stores list error', err)
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 })
  }
}
