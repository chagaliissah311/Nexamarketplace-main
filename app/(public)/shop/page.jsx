import Link from 'next/link'
import { SHOP_CATEGORIES } from '@/lib/shopCategories'
import { createShareMetadata } from '@/lib/shareMetadata'

export const metadata = createShareMetadata({
  title: 'Shop - NexaAfriqa',
  description: 'Shop fashion, home and living, and art and design products from trusted local sellers.',
  path: '/shop',
})

export default function ShopPage() {
  return (
    <div className="max-w-6xl mx-auto px-4 py-16">
      <h1 className="text-3xl font-semibold mb-4">Shop</h1>
      <p className="text-slate-600 mb-6 max-w-2xl">
        Discover products, experiences, and trusted local sellers across the NexaAfriqa marketplace.
      </p>
      <div className="mb-8 flex flex-wrap gap-3">
        <Link href="/explore" className="rounded-full bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-700">Browse all listings</Link>
        <Link href="/stores" className="rounded-full border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:border-slate-300">Explore stores</Link>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        {SHOP_CATEGORIES.map(cat => (
          <Link key={cat.value} href={`/categories/${cat.slug}`} className="block rounded-xl border border-slate-200 bg-white p-4 text-center shadow-sm transition hover:-translate-y-0.5 hover:shadow-md">
            {cat.name}
          </Link>
        ))}
      </div>
    </div>
  )
}
