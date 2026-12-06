import Image from 'next/image'
import { notFound } from 'next/navigation'
import Link from 'next/link'
import { getApprovedCreatorById } from '@/modules/creators/index.js'
import EntertainmentExperience from '@/components/EntertainmentExperience'
import { createShareMetadata } from '@/lib/shareMetadata'

export const dynamic = 'force-dynamic'

export async function generateMetadata({ params }) {
  const { id } = await params
  const creator = await getApprovedCreatorById(id)
  const path = `/creators/${encodeURIComponent(id)}`
  const isPublicCreator = creator?.status === 'approved'
    && creator.user?.store?.status === 'approved'
    && creator.user.store.isActive

  if (!isPublicCreator) {
    return createShareMetadata({
      title: 'Creator not found | NexaAfriqa',
      description: 'This creator profile is unavailable.',
      path,
    })
  }

  return createShareMetadata({
    title: `${creator.name} | NexaAfriqa Creator`,
    description: creator.bio || `Meet ${creator.name}, an approved creator on NexaAfriqa.`,
    path,
    image: creator.user?.image || creator.portfolio?.[0],
  })
}

function getImageUrls(portfolio) {
  if (!Array.isArray(portfolio)) return []
  return portfolio.filter((item) => {
    if (typeof item !== 'string') return false
    const trimmed = item.trim()
    if (!trimmed) return false
    if (trimmed.startsWith('http')) return true
    if (trimmed.startsWith('/') || trimmed.startsWith('public/')) return true
    return false
  })
}

export default async function CreatorPage({ params }) {
  const { id } = await params
  if (!id) return notFound()

  const creator = await getApprovedCreatorById(id)
  if (!creator || creator.status !== 'approved') return notFound()

  const store = creator.user?.store
  if (!store || store.status !== 'approved' || !store.isActive) return notFound()

  const portfolioImages = getImageUrls(creator.portfolio)
  const ratingItems = store.products?.flatMap((product) => product.rating || []) || []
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
            <h2 className="text-xl font-semibold mb-3">Creator community</h2>
            <p className="text-sm text-slate-500">Updates, fan comments, and bundled offers for this creator.</p>
            <div className="mt-4">
              <EntertainmentExperience creatorId={creator.id} />
            </div>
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
              <div className="relative h-64 overflow-hidden rounded-xl bg-slate-100">
                <Image
                  src={creator.user?.image || portfolioImages[0] || '/placeholder.png'}
                  alt={`${creator.name} profile`}
                  fill
                  className="object-cover"
                />
              </div>
              <div className="grid gap-3">
                {portfolioImages.length > 0 ? (
                  portfolioImages.slice(0, 4).map((url, index) => (
                    <div key={index} className="relative h-32 overflow-hidden rounded-xl bg-slate-100">
                      <Image src={url} alt={`${creator.name} portfolio ${index + 1}`} fill className="object-cover" />
                    </div>
                  ))
                ) : (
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
            <p className="text-sm text-slate-600">
              Status: <span className="font-medium text-slate-800">{creator.status}</span>
            </p>
            <p className="text-sm text-slate-600 mt-2">Joined: {new Date(creator.createdAt).toLocaleDateString()}</p>
          </div>
        </aside>
      </div>
    </div>
  )
}
