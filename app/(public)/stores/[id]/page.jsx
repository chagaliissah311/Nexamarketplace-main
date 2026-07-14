import { notFound } from 'next/navigation'
import prisma from '@/lib/prisma'
import Link from 'next/link'

export const dynamic = 'force-dynamic'

export default async function StorePage({ params }) {
  const { id } = await params
  if (!id) return notFound()

  const store = await prisma.store.findUnique({
    where: { id },
    select: {
      id: true,
      name: true,
      description: true,
      logo: true,
      bannerImage: true,
      address: true,
      email: true,
      isActive: true,
      status: true
    }
  })
  if (!store || !store.isActive || store.status !== 'approved') return notFound()

  const services = await prisma.product.findMany({ where: { storeId: id, isAvailable: true }, select: { id: true, name: true, price: true, mrp: true, images: true, type: true } })

  return (
    <div className="max-w-4xl mx-auto px-4 py-16">
      <div className="flex items-center gap-4">
        <img src={store.logo || '/logo-placeholder.svg'} alt={store.name} className="w-20 h-20 rounded object-cover" />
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
                <img src={(p.images && p.images[0]) || '/product-placeholder.svg'} alt={p.name} className="w-20 h-20 object-cover rounded" />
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
