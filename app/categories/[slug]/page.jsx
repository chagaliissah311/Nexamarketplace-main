import ProductCard from '@/components/ProductCard'
import { findShopCategory, SHOP_CATEGORIES } from '@/lib/shopCategories'
import { listCatalog } from '@/modules/catalog'
import { notFound } from 'next/navigation'
import { createShareMetadata } from '@/lib/shareMetadata'

export const dynamic = 'force-dynamic'
export const revalidate = 0

async function getProductsByCategory(category) {
  const result = await listCatalog({
    where: { category: category.value, isAvailable: true },
    pageSize: 100,
    include: { rating: true, store: true },
    count: false,
  })

  return result.products.map((product) => JSON.parse(JSON.stringify(product)))
}

export function generateStaticParams() {
  return SHOP_CATEGORIES.map(({ slug }) => ({ slug }))
}

export async function generateMetadata({ params }) {
  const { slug } = await params
  const category = findShopCategory(slug)
  if (!category) {
    return createShareMetadata({
      title: 'Category not found | NexaAfriqa',
      description: 'This product category is unavailable.',
      path: `/categories/${encodeURIComponent(slug)}`,
    })
  }

  return createShareMetadata({
    title: `${category.name} Products`,
    description: `Browse products in the ${category.name} category.`,
    path: `/categories/${encodeURIComponent(slug)}`,
  })
}

export default async function CategoryPage({ params }) {
  const { slug } = await params
  const category = findShopCategory(slug)
  if (!category) notFound()
  const products = await getProductsByCategory(category)

  return (
    <main className="mx-auto max-w-7xl px-6 py-16">
      <h1 className="mb-2 text-3xl font-bold text-slate-800">{category.name}</h1>
      <p className="mb-8 text-slate-600">Products posted by stores under {category.name}.</p>
      {products.length ? (
        <div className="grid grid-cols-1 gap-8 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
          {products.map((product) => <ProductCard key={product.id} product={product} />)}
        </div>
      ) : (
        <div className="rounded-2xl border border-dashed border-slate-300 py-16 text-center text-slate-500">
          No {category.name.toLowerCase()} products have been posted yet.
        </div>
      )}
    </main>
  )
}
