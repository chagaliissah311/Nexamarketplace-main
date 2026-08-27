import Image from 'next/image'
import Link from 'next/link'
import { findPublicStores } from '@/services/store.service'
import { StoreVerifiedBadge } from '@/components/VerifiedBadge'
import AsyncState from '@/components/ui/AsyncState'

export const dynamic = 'force-dynamic'
export const revalidate = 0

export const metadata = {
  title: 'Stores - NexaAfriqa',
  description: 'Business directory of verified stores and local businesses.'
}

export default async function StoresPage() {
  const stores = await findPublicStores()
 
  return (
    <div className="max-w-6xl mx-auto px-4 py-16">
      <h1 className="text-3xl font-semibold mb-4">Stores</h1>
      {!stores.length && <AsyncState type="empty" title="No stores available" message="Approved stores will appear here when they begin publishing." />}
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
                <p className="text-sm text-slate-500">{s.address || s.username}</p>
                <p className="text-sm text-slate-400 mt-1">{s.description?.slice(0, 140)}</p>
              </div>
            </div>
            <div className="mt-4 flex items-center justify-between gap-4">
              <span className="text-sm text-slate-500">{s._count.products} product{s._count.products === 1 ? '' : 's'}</span>
              <Link href={`/stores/${s.id}#products`} className="text-sm text-purple-600 hover:underline">View products</Link>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
