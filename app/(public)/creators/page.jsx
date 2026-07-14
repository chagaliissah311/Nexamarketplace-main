import Link from 'next/link'
import prisma from '@/lib/prisma'

export const metadata = {
  title: 'Creators - NexaMarketplace',
  description: 'Discover creators, artists and talent on NexaMarketplace.'
}

function getImageUrls(portfolio) {
  if (!Array.isArray(portfolio)) return []
  return portfolio.filter((item) => typeof item === 'string' && item.startsWith('http'))
}

export default async function CreatorsPage() {
  const creators = await prisma.creatorApplication.findMany({
    where: {
      status: 'approved',
      user: {
        store: { status: 'approved', isActive: true },
      },
    },
    orderBy: { createdAt: 'desc' },
    select: {
      id: true,
      name: true,
      bio: true,
      portfolio: true,
      user: {
        select: {
          id: true,
          email: true,
          image: true,
          store: {
            select: {
              products: {
                select: {
                  rating: {
                    select: { rating: true, review: true }
                  }
                }
              }
            }
          }
        }
      },
      createdAt: true,
    }
  })

  return (
    <div className="max-w-6xl mx-auto px-4 py-16">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-3xl font-semibold">Creators</h1>
          <p className="text-sm text-slate-500 mt-1">Browse approved creators and talent on NexaMarketplace.</p>
        </div>
        <Link href="/creators/join" className="px-4 py-2 bg-green-600 text-white rounded">Join as Creator</Link>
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
              <Link key={creator.id} href={`/creators/${creator.id}`} className="block overflow-hidden rounded-lg border border-slate-200 bg-white shadow-sm transition hover:shadow-md">
                <div className="relative h-44 overflow-hidden bg-slate-100">
                  <img
                    src={primaryImage}
                    alt={`${creator.name} profile`}
                    className="h-full w-full object-cover"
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
                      <p>{ratingCount} rating{ratingCount === 1 ? '' : 's'}</p>
                    </div>
                  </div>
                  <p className="text-sm text-slate-600 mt-4 line-clamp-3">{creator.bio || 'No bio provided yet.'}</p>
                  {imageUrls.length > 0 && (
                    <div className="mt-4 grid grid-cols-3 gap-2">
                      {imageUrls.slice(0, 3).map((url, index) => (
                        <img
                          key={index}
                          src={url}
                          alt={`${creator.name} portfolio ${index + 1}`}
                          className="h-16 w-full rounded-lg object-cover"
                        />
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
