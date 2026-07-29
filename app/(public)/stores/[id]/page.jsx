import Image from 'next/image'
import { notFound } from 'next/navigation'
import { findPublicStoreById, findPublicStoreServices } from '@/services/store.service'
import Link from 'next/link'
import { getLocalFallback } from '@/lib/imageOptimizer'

export const dynamic = 'force-dynamic'

export default async function StorePage({ params }) {
  const { id } = await params
  if (!id) return notFound()

  const store = await findPublicStoreById(id)
  if (!store || !store.isActive || store.status !== 'approved') return notFound()

  const services = await findPublicStoreServices(id)

  return (
    <div className="max-w-4xl mx-auto px-4 py-16">
      <div className="flex items-center gap-4">
        <div className="relative h-20 w-20 overflow-hidden rounded bg-slate-100">
          <Image src={store.logo || '/logo-placeholder.svg'} alt={store.name} fill className="object-cover" onError={(e) => { e.currentTarget.src = getLocalFallback(e.currentTarget.src) || '/logo-placeholder.svg' }} />
        </div>
        <div>
          <h1 className="text-2xl font-semibold">{store.name}</h1>
          <p className="text-sm text-slate-500">{store.address}</p>
        </div>
      </div>

      <p className="mt-6 text-slate-700">{store.description}</p>

      <h2 className="text-xl font-semibold mt-8 mb-4">Services & Products</h2>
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
