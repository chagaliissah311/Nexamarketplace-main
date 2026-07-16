import Link from 'next/link'
import Image from 'next/image'
import { creators } from '@/data/creators'

export default function CreatorsListPage() {
  return (
    <main className="max-w-5xl mx-auto px-4 py-16">
      <h1 className="text-3xl font-semibold mb-6">Creators</h1>
      <p className="text-slate-600 mb-8">Browse creators and visit their stores to purchase services and products.</p>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
        {creators.map((c) => (
          <Link key={c.id} href={`/creators/${c.id}`} className="group block rounded-lg bg-white/5 p-4 hover:bg-white/7 transition">
            <div className="flex items-center gap-4">
              <div className="w-20 h-20 rounded-full overflow-hidden bg-slate-800">
                <Image src={c.image} alt={c.name} width={80} height={80} className="object-cover" />
              </div>
              <div>
                <h3 className="text-lg font-semibold">{c.name}</h3>
                <p className="text-sm text-slate-300 mt-1">{c.bio.slice(0, 120)}{c.bio.length > 120 ? '…' : ''}</p>
              </div>
            </div>
          </Link>
        ))}
      </div>
    </main>
  )
}
