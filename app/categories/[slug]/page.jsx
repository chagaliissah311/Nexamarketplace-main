import ProductCard from '@/components/ProductCard'
import { notFound } from 'next/navigation'

export const dynamic = 'force-dynamic'

async function getProductsByCategory(slug) {
  const res = await fetch(`${process.env.NEXT_PUBLIC_BASE_URL || ''}/api/products`, {
    cache: 'no-store'
  })
  if (!res.ok) return []
  const data = await res.json()
  const products = Array.isArray(data.products) ? data.products : Array.isArray(data) ? data : []
  return products.filter(p =>
    p.category
      ? p.category.toLowerCase().replace(/[^a-z0-9]+/g, '-') === slug
      : false
  )
}

export async function generateStaticParams() {
  return []
}

export async function generateMetadata({ params }) {
  const { slug } = await params
  const formattedSlug =
    typeof slug === 'string'
      ? slug.replace(/-/g, ' ').replace(/\b\w/g, c => c.toUpperCase())
      : 'Category'

  return {
    title: `${formattedSlug} Products`,
    description: `Browse products in the ${formattedSlug} category.`
  }
}

export default async function CategoryPage({ params }) {
  const { slug } = await params
  const products = await getProductsByCategory(slug)
  if (products.length === 0) return notFound()

  return (
    <div className="max-w-7xl mx-auto px-6 py-16">
      <h1 className="text-3xl font-bold text-slate-800 mb-8 capitalize">
        {slug
          ? slug.replace(/-/g, ' ')
          : 'Category'}
      </h1>
      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-8">
        {products.map(product => (
          <ProductCard key={product.id} product={product} />
        ))}
      </div>
    </div>
  )
}
