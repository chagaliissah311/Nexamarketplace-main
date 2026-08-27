import Image from 'next/image'
import Link from 'next/link'
import { findPublicStores } from '@/services/store.service'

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
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        {stores.map(s => (
          <div key={s.id} className="block p-4 bg-white rounded shadow hover:shadow-md transition">
            <div className="flex items-center gap-4">
              <div className="relative h-16 w-16 overflow-hidden rounded bg-slate-100">
                <Image src={s.logo || '/logo-placeholder.svg'} alt={s.name} fill className="object-cover" />
              </div>
              <div className="flex-1">
                <h3 className="font-semibold">{s.name}</h3>
                {s.user?.verificationProfile?.identityStatus === 'APPROVED' && <span title="Identity reviewed by NexaAfriqa; not a transaction guarantee" className="mt-1 inline-flex rounded-full bg-blue-50 px-2 py-0.5 text-xs font-semibold text-blue-700">✓ Verified {s.user.verificationProfile.profileType.toLowerCase()}</span>}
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
