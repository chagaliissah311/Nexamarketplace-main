import Image from 'next/image'
import Link from 'next/link'
import { findFeaturedStores } from '@/services/store.service'
import { StoreVerifiedBadge } from '@/components/VerifiedBadge'

const StoresSection = async () => {
  const stores = await findFeaturedStores().catch(() => [])

  return (
    <section className="py-16">
      <div className="max-w-6xl mx-auto px-4">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-2xl font-semibold mb-3">Trusted stores</h3>
            <p className="text-slate-600 mb-6 max-w-2xl">Explore verified businesses, creators, and local sellers behind the next product, booking, or rental you need.</p>
          </div>
          <Link href="/stores" className="inline-block bg-purple-600 hover:bg-purple-700 text-white px-5 py-3 rounded">
            Browse stores
          </Link>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {stores.map((store) => (
            <Link
              key={store.id}
              data-testid="store-card"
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
