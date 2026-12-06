import Image from 'next/image'
import Link from 'next/link'
import { getApprovedCreators } from '@/modules/creators/index.js'
import { createShareMetadata } from '@/lib/shareMetadata'

export const metadata = createShareMetadata({
  title: 'Creators - NexaAfriqa',
  description: 'Discover creators, artists and talent on NexaAfriqa.',
  path: '/creators',
})

export const dynamic = 'force-dynamic'

function getImageUrls(portfolio) {
  if (!Array.isArray(portfolio)) return []
  return portfolio.filter((item) => {
    if (typeof item !== 'string') return false
    if (!item.trim()) return false
    if (item.startsWith('http')) return true
    if (item.startsWith('/') || item.startsWith('public/')) return true
    return false
  })
}

export default async function CreatorsPage() {
  let creators = []

  try {
    creators = await getApprovedCreators()
  } catch (error) {
    console.warn('Failed to load creators for the public page:', error?.message || error)
  }

  return (
    <div className="max-w-6xl mx-auto px-4 py-16">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-3xl font-semibold">Creators</h1>
          <p className="text-sm text-slate-500 mt-1">Browse approved creators and talent on NexaAfriqa.</p>
        </div>
        <Link href="/creators/join" className="px-4 py-2 bg-green-600 text-white rounded">
          Join as Creator
        </Link>
      </div>

      {creators.length ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {creators.map((creator) => {
            const imageUrls = getImageUrls(creator.portfolio)
            const primaryImage = creator.user?.image || imageUrls[0] || '/placeholder.png'
            const ratingItems = creator.user?.store?.products?.flatMap((product) => product.rating || []) || []
            const ratingCount = ratingItems.length
            const averageRating = ratingCount
              ? ratingItems.reduce((sum, item) => sum + item.rating, 0) / ratingCount
              : 0

            return (
              <Link
                key={creator.id}
                href={`/creators/${creator.id}`}
                className="group block overflow-hidden rounded-lg border border-slate-200 bg-white shadow-sm transition hover:shadow-md"
              >
                <div className="relative h-44 overflow-hidden bg-slate-100">
                  <Image
                    src={primaryImage}
                    alt={`${creator.name} profile`}
                    fill
                    className="object-cover"
                  />
                </div>
                <div className="p-5">
                  <div className="flex items-center justify-between gap-4">
                    <div>
                      <h3 className="font-semibold text-slate-900">{creator.name}</h3>
                      <p className="text-sm text-slate-500 mt-1">{creator.user?.email || 'Creator'}</p>
                    </div>
                    <div className="text-right text-sm text-slate-600">
                      <p className="font-semibold text-slate-900">{averageRating ? averageRating.toFixed(1) : '—'}/5</p>
                      <p>
                        {ratingCount} rating{ratingCount === 1 ? '' : 's'}
                      </p>
                    </div>
                  </div>
                  <p className="text-sm text-slate-600 mt-4 line-clamp-3">{creator.bio || 'No bio provided yet.'}</p>
                  {imageUrls.length > 0 && (
                    <div className="mt-4 grid grid-cols-3 gap-2">
                      {imageUrls.slice(0, 3).map((url, index) => (
                        <div key={index} className="relative h-16 w-full overflow-hidden rounded-lg bg-slate-100">
                          <Image
                            src={url}
                            alt={`${creator.name} portfolio ${index + 1}`}
                            fill
                            className="object-cover"
                          />
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </Link>
            )
          })}
        </div>
      ) : (
        <div className="rounded-lg border border-dashed border-slate-300 bg-slate-50 p-10 text-center text-slate-500">
          No approved creators are available yet. Ask your creators to apply and wait for admin approval.
        </div>
      )}
    </div>
  )
}
