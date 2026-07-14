import Link from 'next/link'

export const metadata = {
  title: 'Creators - NexaMarketplace',
  description: 'Discover creators, artists and talent on NexaMarketplace.'
}

export default function CreatorsPage() {
  const dummy = [
    { id: 'a1', name: 'Alice Maker', role: 'Artist' },
    { id: 'b2', name: 'Ben Creator', role: 'Musician' }
  ]

  return (
    <div className="max-w-6xl mx-auto px-4 py-16">
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-3xl font-semibold">Creators</h1>
        <Link href="/creators/join" className="px-4 py-2 bg-green-600 text-white rounded">Join as Creator</Link>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        {dummy.map(c => (
          <Link key={c.id} href={`/creators/${c.id}`} className="block p-4 bg-white rounded shadow">
            <h3 className="font-semibold">{c.name}</h3>
            <p className="text-sm text-slate-500">{c.role}</p>
          </Link>
        ))}
      </div>
    </div>
  )
}
