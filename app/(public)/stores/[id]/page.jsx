import Image from 'next/image'
import { notFound } from 'next/navigation'
import { findPublicStoreById, findPublicStoreServices } from '@/services/store.service'
import Link from 'next/link'
import { getLocalFallback } from '@/lib/imageOptimizer'
import { StoreVerifiedBadge } from '@/components/VerifiedBadge'
import { CalendarDays, CheckCircle2, MessageCircle, PackageCheck, Star } from 'lucide-react'

export const dynamic = 'force-dynamic'

export default async function StorePage({ params }) {
  const { id } = await params
  if (!id) {
    return (
      <div className="mx-auto max-w-xl px-4 py-20 text-center">
        <p className="text-lg font-medium text-slate-700">Store details are unavailable.</p>
        <Link href="/stores" className="mt-4 inline-block text-sm font-medium text-violet-600 hover:text-violet-500">
          ← Back to stores
        </Link>
      </div>
    )
  }

  const store = await findPublicStoreById(id)
  if (!store) {
    return (
      <div className="mx-auto max-w-xl px-4 py-20 text-center">
        <h1 className="text-3xl font-semibold text-slate-900">Store unavailable</h1>
        <p className="mt-3 text-slate-600">This store record could not be loaded right now.</p>
        <Link href="/stores" className="mt-6 inline-block rounded bg-slate-900 px-5 py-2 text-sm font-medium text-white hover:bg-slate-700">
          Browse stores
        </Link>
      </div>
    )
  }

  const services = await findPublicStoreServices(id)
  const metrics = store.trustMetrics || {}

  return (
    <div className="mx-auto max-w-5xl px-4 py-12 sm:py-16">
      <section className="ui-card p-5 sm:p-7">
      <div className="flex flex-col items-center gap-4 text-center sm:flex-row sm:text-left">
        <div className="relative h-20 w-20 overflow-hidden rounded bg-slate-100">
          <Image src={store.logo || '/logo-placeholder.svg'} alt={store.name} fill sizes="80px" className="object-cover" onError={(e) => { e.currentTarget.src = getLocalFallback(e.currentTarget.src) || '/logo-placeholder.svg' }} />
        </div>
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-semibold">{store.name}</h1>
            <StoreVerifiedBadge verification={store.user?.verificationProfile} />
          </div>
          <p className="text-sm text-slate-500">{[store.town, store.city].filter(Boolean).join(', ') || store.address}</p>
        </div>
      </div>

      <p className="mt-6 leading-7 text-slate-700">{store.description}</p>

      <div className="mt-6 grid grid-cols-2 gap-3 border-t border-slate-100 pt-5 sm:grid-cols-5" aria-label="Seller trust indicators">
        <TrustMetric icon={Star} label="Rating" value={metrics.reviewCount ? `${Number(metrics.averageRating).toFixed(1)} (${metrics.reviewCount})` : 'New'} />
        <TrustMetric icon={PackageCheck} label="Completed" value={metrics.completedOrders || 0} />
        <TrustMetric icon={MessageCircle} label="Response rate" value={metrics.responseRate == null ? 'New' : `${metrics.responseRate}%`} />
        <TrustMetric icon={CheckCircle2} label="Products" value={store._count?.products || 0} />
        <TrustMetric icon={CalendarDays} label="Selling since" value={new Date(store.createdAt).getFullYear()} />
      </div>
      </section>

      <h2 id="products" className="text-xl font-semibold mt-8 mb-4">Products from this store</h2>
      {services.length ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {services.map(p => (
            <Link key={p.id} href={`/product/${p.id}`} className="block p-4 bg-white rounded shadow">
              <div className="flex gap-3">
                <div className="relative h-20 w-20 overflow-hidden rounded bg-slate-100">
                  <Image src={(p.images && p.images[0]) || '/product-placeholder.svg'} alt={p.name} fill sizes="80px" className="object-cover" onError={(e) => { e.currentTarget.src = getLocalFallback(e.currentTarget.src) || '/product-placeholder.svg' }} />
                </div>
                <div>
                  <h3 className="font-semibold">{p.name}</h3>
                  <p className="text-sm text-slate-500">{p.type}</p>
                  <p className="text-sm text-slate-700 mt-1">Ksh {p.price?.toString()}</p>
                </div>
              </div>
            </Link>
          ))}
        </div>
      ) : (
        <div className="ui-status text-center text-slate-500">This seller has not published any available products yet.</div>
      )}
    </div>
  )
}

function TrustMetric({ icon: Icon, label, value }) {
  return (
    <div className="rounded-xl bg-slate-50 p-3">
      <Icon className="mx-auto size-5 text-blue-600 sm:mx-0" aria-hidden="true" />
      <p className="mt-2 text-xs text-slate-500">{label}</p>
      <p className="font-semibold text-slate-900">{value}</p>
    </div>
  )
}
