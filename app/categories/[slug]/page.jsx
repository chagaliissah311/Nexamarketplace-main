import ProductCard from '@/components/ProductCard'
import { notFound } from 'next/navigation'

async function getProductsByCategory(slug) {
  const res = await fetch(`${process.env.NEXT_PUBLIC_BASE_URL || ''}/api/products`, {
    next: { revalidate: 60 }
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
  const res = await fetch(`${process.env.NEXT_PUBLIC_BASE_URL || ''}/api/products`, {
    next: { revalidate: 3600 }
  })
  const data = await res.json()
  const products = Array.isArray(data.products) ? data.products : Array.isArray(data) ? data : []
  const categories = [
    ...new Set(
      products
        .map(p =>
          p.category
            ? p.category.toLowerCase().replace(/[^a-z0-9]+/g, '-')
            : null
        )
        .filter(Boolean)
    )
  ]
  return categories.map(slug => ({ slug }))
}

export async function generateMetadata({ params }) {
  const slug = params?.slug || 'category'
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
  const products = await getProductsByCategory(params.slug)
  if (products.length === 0) return notFound()

  return (
    <div className="max-w-7xl mx-auto px-6 py-16">
      <h1 className="text-3xl font-bold text-slate-800 mb-8 capitalize">
        {params?.slug
          ? params.slug.replace(/-/g, ' ')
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
