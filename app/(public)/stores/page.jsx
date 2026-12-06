import Image from 'next/image'
import Link from 'next/link'
import { findPublicStores } from '@/modules/stores/index.js'
import { StoreVerifiedBadge } from '@/components/VerifiedBadge'
import AsyncState from '@/components/ui/AsyncState'
import { createShareMetadata } from '@/lib/shareMetadata'

export const revalidate = 300

export const metadata = createShareMetadata({
  title: 'Stores - NexaAfriqa',
  description: 'Browse verified stores and local businesses offering trusted products and services across Kenya.',
  path: '/stores',
})

export default async function StoresPage() {
  const stores = await findPublicStores()
 
  return (
    <div className="max-w-6xl mx-auto px-4 py-16">
      <div className="mb-8">
        <h1 className="text-3xl font-semibold mb-4">Stores</h1>
        <p className="max-w-2xl text-slate-600">
          Discover verified businesses, creators, and local sellers behind the products and experiences you see on NexaAfriqa.
        </p>
      </div>
      {!stores.length && (
        <AsyncState
          type="empty"
          title="No stores published yet"
          message="Approved stores will appear here as soon as they begin publishing products and services."
        />
      )}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        {stores.map(s => (
          <div key={s.id} className="ui-card p-4 transition hover:-translate-y-0.5 hover:shadow-lg">
            <div className="flex items-center gap-4">
              <div className="relative h-16 w-16 overflow-hidden rounded bg-slate-100">
                <Image src={s.logo || '/logo-placeholder.svg'} alt={s.name} fill sizes="64px" className="object-cover" />
              </div>
              <div className="flex-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <h3 className="font-semibold">{s.name}</h3>
                  <StoreVerifiedBadge verification={s.user?.verificationProfile} compact />
                </div>
                <p className="text-sm text-slate-500">{s.address || s.username || 'Verified seller'}</p>
                <p className="mt-1 text-sm text-slate-400">{s.description?.slice(0, 140) || 'Store profile is being updated.'}</p>
              </div>
            </div>
            <div className="mt-4 flex items-center justify-between gap-4">
              <span className="text-sm text-slate-500">{s._count.products} product{s._count.products === 1 ? '' : 's'}</span>
              <Link data-testid="store-card" href={`/stores/${s.id}#products`} className="text-sm text-purple-600 hover:underline">View products</Link>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
