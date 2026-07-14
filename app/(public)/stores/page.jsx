import Link from 'next/link'
import prisma from '@/lib/prisma'

export const metadata = {
  title: 'Stores - NexaMarketplace',
  description: 'Business directory of verified stores and local businesses.'
}

export default async function StoresPage() {
  const stores = await prisma.store.findMany({
    where: { isActive: true, status: 'approved' },
    select: {
      id: true,
      name: true,
      username: true,
      description: true,
      logo: true,
      address: true,
      _count: { select: { products: true } }
    }
  })
 
  return (
    <div className="max-w-6xl mx-auto px-4 py-16">
      <h1 className="text-3xl font-semibold mb-4">Stores</h1>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        {stores.map(s => (
          <div key={s.id} className="block p-4 bg-white rounded shadow hover:shadow-md transition">
            <div className="flex items-center gap-4">
              <img src={s.logo || '/logo-placeholder.svg'} alt={s.name} className="w-16 h-16 rounded object-cover" />
              <div className="flex-1">
                <h3 className="font-semibold">{s.name}</h3>
                <p className="text-sm text-slate-500">{s.address || s.username}</p>
                <p className="text-sm text-slate-400 mt-1">{s.description?.slice(0, 140)}</p>
              </div>
            </div>
            <div className="mt-4 flex items-center justify-between gap-4">
              <span className="text-sm text-slate-500">{s._count.products} product{s._count.products === 1 ? '' : 's'}</span>
              <Link href={`/stores/${s.id}`} className="text-sm text-purple-600 hover:underline">View products</Link>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
