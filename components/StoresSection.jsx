import prisma from '@/lib/prisma'
import Link from 'next/link'

const StoresSection = async () => {
  const stores = await prisma.store.findMany({
    where: { isActive: true, status: 'approved' },
    take: 4,
    select: { id: true, name: true, logo: true, description: true, address: true, username: true }
  })

  return (
    <section className="py-16">
      <div className="max-w-6xl mx-auto px-4">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-2xl font-semibold mb-3">Business & Stores</h3>
            <p className="text-slate-600 mb-6 max-w-2xl">Discover verified local businesses and storefronts across multiple categories.</p>
          </div>
          <Link href="/stores" className="inline-block bg-purple-600 hover:bg-purple-700 text-white px-5 py-3 rounded">Browse Stores</Link>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {stores.map(s => (
            <Link key={s.id} href={`/stores/${s.id}`} className="block p-4 bg-white rounded shadow hover:shadow-md transition">
              <div className="flex items-center gap-3">
                <img src={s.logo || '/logo-placeholder.svg'} alt={s.name} className="w-12 h-12 rounded object-cover" />
                <div>
                  <h4 className="font-semibold">{s.name}</h4>
                  <p className="text-xs text-slate-500">{s.address || s.username}</p>
                </div>
              </div>
            </Link>
          ))}
        </div>
      </div>
    </section>
  )
}

export default StoresSection
