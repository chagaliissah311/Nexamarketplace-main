import Link from 'next/link'
import Image from 'next/image'
import { notFound } from 'next/navigation'
import { ArrowLeft, Play } from 'lucide-react'
import { findPublicStoreById, findPublicStoreServices } from '@/modules/stores/index.js'
import { getProductVideos } from '@/lib/storeVideo'
import StoreVideoPlayer from '@/components/StoreVideoPlayer'
import { StoreVerifiedBadge } from '@/components/VerifiedBadge'

export const dynamic = 'force-dynamic'

export default async function StoreVideosPage({ params }) {
  const { id } = await params
  const store = await findPublicStoreById(id)
  if (!store) notFound()
  const products = await findPublicStoreServices(id)
  const videos = products.flatMap(product => getProductVideos(product).map(video => ({ product, video })))

  return (
    <main className="mx-auto max-w-6xl px-4 py-10 sm:py-16">
      <Link href={`/stores/${store.id}`} className="mb-6 inline-flex items-center gap-2 text-sm font-semibold text-slate-600 hover:text-violet-700"><ArrowLeft size={16} /> Back to {store.name}</Link>
      <header className="rounded-3xl bg-slate-950 p-6 text-white sm:p-10">
        <div className="flex flex-wrap items-center gap-4">
          <Image src={store.logo || '/logo-placeholder.svg'} width={72} height={72} alt={store.name} className="h-18 w-18 rounded-2xl bg-white object-cover" />
          <div><p className="text-xs font-semibold uppercase tracking-widest text-violet-300">Vendor videos</p><h1 className="mt-2 text-3xl font-bold sm:text-4xl">Watch {store.name}</h1></div>
          <StoreVerifiedBadge verification={store.user?.verificationProfile} />
        </div>
        <p className="mt-6 max-w-2xl leading-7 text-slate-300">See this vendor’s work, discover their products, and find something you love.</p>
        <p className="mt-4 text-sm text-violet-200">{videos.length} {videos.length === 1 ? 'video' : 'videos'}</p>
      </header>

      {videos.length ? (
        <section aria-label={`${store.name} videos`} className="mt-8 grid gap-6 md:grid-cols-2">
          {videos.map(({ product, video }, index) => (
            <article key={`${product.id}-${index}`} className="rounded-3xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
              <StoreVideoPlayer video={video} title={`${product.name} — video ${index + 1}`} />
              <div className="mt-5 flex flex-wrap items-center justify-between gap-4 border-t border-slate-100 pt-5">
                <h2 className="text-lg font-semibold text-slate-900">{product.name}</h2>
                <Link href={`/items/${product.id}`} className="rounded-full bg-violet-50 px-4 py-2 text-sm font-semibold text-violet-700 hover:bg-violet-100">View product →</Link>
              </div>
            </article>
          ))}
        </section>
      ) : (
        <section className="mt-8 rounded-3xl border border-dashed border-slate-300 px-6 py-14 text-center">
          <Play className="mx-auto text-violet-600" size={32} aria-hidden="true" />
          <h2 className="mt-4 text-xl font-semibold text-slate-900">Videos are on the way</h2>
          <p className="mt-2 text-slate-600">This vendor has not shared any videos for their available products yet.</p>
          <Link href={`/stores/${store.id}#products`} className="mt-5 inline-block font-semibold text-violet-700 hover:underline">Browse their products →</Link>
        </section>
      )}
    </main>
  )
}
