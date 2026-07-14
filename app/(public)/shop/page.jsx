import Link from 'next/link'

export const metadata = {
  title: 'Shop - NexaMarketplace',
  description: 'Product marketplace across categories: Fashion, Electronics, Home, Beauty, Food, Art, Health.'
}

export default function ShopPage() {
  return (
    <div className="max-w-6xl mx-auto px-4 py-16">
      <h1 className="text-3xl font-semibold mb-4">Shop</h1>
      <p className="text-slate-600 mb-6">Browse product categories and discover items from sellers across NexaMarketplace.</p>
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
        {['Fashion','Electronics','Home','Beauty','Food','Art','Health'].map(cat => (
          <Link key={cat} href={`/explore?category=${encodeURIComponent(cat.toUpperCase())}`} className="block p-4 bg-white rounded shadow text-center">
            {cat}
          </Link>
        ))}
      </div>
    </div>
  )
}
