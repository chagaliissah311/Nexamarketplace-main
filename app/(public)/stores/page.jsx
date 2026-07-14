import Link from 'next/link'

export const metadata = {
  title: 'Stores - NexaMarketplace',
  description: 'Business directory of verified stores and local businesses.'
}

export default function StoresPage() {
  const dummy = [
    { id: '1', name: 'Nexa Studio', location: 'Nairobi', category: 'Entertainment' },
    { id: '2', name: 'Green Farms', location: 'Naivasha', category: 'Agriculture' },
  ]

  return (
    <div className="max-w-6xl mx-auto px-4 py-16">
      <h1 className="text-3xl font-semibold mb-4">Stores</h1>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        {dummy.map(s => (
          <Link key={s.id} href={`/stores/${s.id}`} className="block p-4 bg-white rounded shadow">
            <h3 className="font-semibold">{s.name}</h3>
            <p className="text-sm text-slate-500">{s.location} • {s.category}</p>
          </Link>
        ))}
      </div>
    </div>
  )
}
