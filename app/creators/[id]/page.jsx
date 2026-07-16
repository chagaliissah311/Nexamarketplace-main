import Image from 'next/image'
import Link from 'next/link'
import { findCreatorById } from '@/data/creators'

export default function CreatorPage({ params }) {
  const { id } = params
  const creator = findCreatorById(id)

  if (!creator) {
    return (
      <main className="max-w-4xl mx-auto px-4 py-16">
        <h1 className="text-2xl font-semibold">Creator not found</h1>
        <p className="mt-4">We couldn\'t find that creator. Return to the <Link href="/creators">creators list</Link>.</p>
      </main>
    )
  }

  return (
    <main className="max-w-4xl mx-auto px-4 py-16">
      <div className="flex flex-col sm:flex-row items-start gap-6">
        <div className="w-40 h-40 rounded-lg overflow-hidden bg-slate-800">
          <Image src={creator.image} alt={creator.name} width={160} height={160} className="object-cover" />
        </div>
        <div>
          <h1 className="text-3xl font-semibold">{creator.name}</h1>
          <p className="mt-4 text-slate-300">{creator.bio}</p>

          <div className="mt-6">
            <Link href={creator.storeUrl} className="inline-flex items-center rounded-md bg-emerald-500 hover:bg-emerald-400 text-white px-4 py-2 font-semibold">
              Visit {creator.name}\'s Store
            </Link>
          </div>
        </div>
      </div>
    </main>
  )
}
