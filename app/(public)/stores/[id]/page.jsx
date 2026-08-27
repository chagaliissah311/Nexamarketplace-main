import Image from 'next/image'
import { notFound } from 'next/navigation'
import { findPublicStoreById, findPublicStoreServices } from '@/services/store.service'
import Link from 'next/link'
import { getLocalFallback } from '@/lib/imageOptimizer'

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

  return (
    <div className="max-w-4xl mx-auto px-4 py-16">
      <div className="flex items-center gap-4">
        <div className="relative h-20 w-20 overflow-hidden rounded bg-slate-100">
          <Image src={store.logo || '/logo-placeholder.svg'} alt={store.name} fill className="object-cover" onError={(e) => { e.currentTarget.src = getLocalFallback(e.currentTarget.src) || '/logo-placeholder.svg' }} />
        </div>
        <div>
          <h1 className="text-2xl font-semibold">{store.name}</h1>
          {store.user?.verificationProfile?.identityStatus === 'APPROVED' && <p title="Identity reviewed by NexaAfriqa; not a transaction guarantee" className="mt-1 inline-flex rounded-full bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-700">✓ Verified {store.user.verificationProfile.profileType.toLowerCase()}</p>}
          <p className="text-sm text-slate-500">{store.address}</p>
        </div>
      </div>

      <p className="mt-6 text-slate-700">{store.description}</p>

      <h2 id="products" className="text-xl font-semibold mt-8 mb-4">Products from this store</h2>
      {services.length ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {services.map(p => (
            <Link key={p.id} href={`/product/${p.id}`} className="block p-4 bg-white rounded shadow">
              <div className="flex gap-3">
                <div className="relative h-20 w-20 overflow-hidden rounded bg-slate-100">
                  <Image src={(p.images && p.images[0]) || '/product-placeholder.svg'} alt={p.name} fill className="object-cover" onError={(e) => { e.currentTarget.src = getLocalFallback(e.currentTarget.src) || '/product-placeholder.svg' }} />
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
        <p className="text-slate-500">No services listed yet.</p>
      )}
    </div>
  )
}
