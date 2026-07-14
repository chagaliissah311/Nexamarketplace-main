import { notFound } from 'next/navigation'
import prisma from '@/lib/prisma'
import Link from 'next/link'

export const dynamic = 'force-dynamic'

function getImageUrls(portfolio) {
  if (!Array.isArray(portfolio)) return []
  return portfolio.filter((item) => typeof item === 'string' && item.startsWith('http'))
}

export default async function CreatorPage({ params }) {
  const { id } = await params
  if (!id) return notFound()

  const creator = await prisma.creatorApplication.findUnique({
    where: { id },
    include: {
      user: {
        select: {
          id: true,
          email: true,
          image: true,
          store: {
            select: {
              status: true,
              isActive: true,
              products: {
                select: {
                  id: true,
                  name: true,
                  rating: {
                    select: {
                      rating: true,
                      review: true,
                    }
                  }
                }
              }
            }
          }
        }
      }
    }
  })

  if (!creator || creator.status !== 'approved') return notFound()
  if (!creator.user?.store || creator.user.store.status !== 'approved' || !creator.user.store.isActive) return notFound()

  const portfolioImages = getImageUrls(creator.portfolio)
  const ratingItems = creator.user.store.products.flatMap((product) => product.rating || [])
  const ratingCount = ratingItems.length
  const averageRating = ratingCount ? ratingItems.reduce((sum, item) => sum + item.rating, 0) / ratingCount : 0

  return (
    <div className="max-w-4xl mx-auto px-4 py-16">
      <div className="flex items-center justify-between gap-4 mb-8">
        <div>
          <h1 className="text-3xl font-semibold">{creator.name}</h1>
          <p className="text-sm text-slate-500 mt-1">Approved creator profile</p>
        </div>
        <Link href="/creators" className="rounded-md bg-slate-900 px-4 py-2 text-white hover:bg-slate-800">
          Back to Creators
        </Link>
      </div>

      <div className="grid gap-8 lg:grid-cols-[1.5fr_1fr]">
        <div className="space-y-6">
          <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
            <h2 className="text-xl font-semibold mb-3">About</h2>
            <p className="text-slate-700 whitespace-pre-line">{creator.bio || 'This creator has not provided a bio yet.'}</p>
          </section>

          <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
            <div className="flex items-center justify-between gap-4 mb-4">
              <div>
                <h2 className="text-xl font-semibold">Creator Gallery</h2>
                <p className="text-sm text-slate-500">Photos from their profile and portfolio.</p>
              </div>
              <div className="text-right">
                <p className="text-sm text-slate-600">{averageRating ? averageRating.toFixed(1) : 'No ratings yet'} / 5</p>
                <p className="text-xs text-slate-500">{ratingCount} client rating{ratingCount === 1 ? '' : 's'}</p>
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="h-64 overflow-hidden rounded-xl bg-slate-100">
                <img
                  src={creator.user?.image || portfolioImages[0] || '/placeholder.png'}
                  alt={`${creator.name} profile`}
                  className="h-full w-full object-cover"
                />
              </div>
              <div className="grid gap-3">
                {portfolioImages.slice(0, 4).map((url, index) => (
                  <div key={index} className="h-32 overflow-hidden rounded-xl bg-slate-100">
                    <img src={url} alt={`${creator.name} portfolio ${index + 1}`} className="h-full w-full object-cover" />
                  </div>
                ))}
                {!portfolioImages.length && (
                  <div className="rounded-xl border border-dashed border-slate-200 p-6 text-center text-slate-500">
                    No portfolio photos available.
                  </div>
                )}
              </div>
            </div>
          </section>

          <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
            <h2 className="text-xl font-semibold mb-3">Client Ratings</h2>
            {ratingItems.length ? (
              <div className="space-y-4">
                {ratingItems.map((rating, index) => (
                  <div key={`${rating.rating}-${index}`} className="rounded-xl border border-slate-100 bg-slate-50 p-4">
                    <div className="flex items-center justify-between gap-3">
                      <p className="font-semibold text-slate-900">Rating {rating.rating} / 5</p>
                    </div>
                    <p className="text-sm text-slate-600 mt-2">{rating.review || 'No review text provided.'}</p>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-slate-500">No client ratings have been submitted yet.</p>
            )}
          </section>
        </div>

        <aside className="space-y-4">
          <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
            <h3 className="text-lg font-semibold mb-3">Contact</h3>
            <p className="text-sm text-slate-600">{creator.user?.email || 'Email not available'}</p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
            <h3 className="text-lg font-semibold mb-3">Profile</h3>
            <p className="text-sm text-slate-600">Status: <span className="font-medium text-slate-800">{creator.status}</span></p>
            <p className="text-sm text-slate-600 mt-2">Joined: {new Date(creator.createdAt).toLocaleDateString()}</p>
          </div>
        </aside>
      </div>
    </div>
  )
}
