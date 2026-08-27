import Image from 'next/image'
import Link from 'next/link'
import { findFeaturedStores } from '@/services/store.service'
import { StoreVerifiedBadge } from '@/components/VerifiedBadge'

export const dynamic = 'force-dynamic'
export const revalidate = 0

const StoresSection = async () => {
  const stores = await findFeaturedStores()

  return (
    <section className="py-16">
      <div className="max-w-6xl mx-auto px-4">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-2xl font-semibold mb-3">Business & Stores</h3>
            <p className="text-slate-600 mb-6 max-w-2xl">Discover verified local businesses and storefronts across multiple categories.</p>
          </div>
          <Link href="/stores" className="inline-block bg-purple-600 hover:bg-purple-700 text-white px-5 py-3 rounded">
            Browse Stores
          </Link>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {stores.map((store) => (
            <Link
              key={store.id}
              href={`/stores/${store.id}#products`}
              className="group block p-4 bg-white rounded shadow hover:shadow-md transition"
            >
              <div className="flex items-center gap-3">
                <div className="relative h-12 w-12 overflow-hidden rounded bg-slate-100">
                  <Image
                    src={store.logo || '/logo-placeholder.svg'}
                    alt={store.name}
                    fill
                    sizes="48px"
                    className="object-cover"
                  />
                </div>
                <div>
                  <div className="flex flex-wrap items-center gap-1">
                    <h4 className="font-semibold">{store.name}</h4>
                    <StoreVerifiedBadge verification={store.user?.verificationProfile} compact />
                  </div>
                  <p className="text-xs text-slate-500">{store.address || store.username}</p>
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
