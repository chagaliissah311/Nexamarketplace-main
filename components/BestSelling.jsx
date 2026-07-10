'use client'

import { useCallback, useMemo, useState } from 'react'
import Title from './Title'
import ProductCard from './ProductCard'
import InfoModal from './InfoModal'
import { useSelector } from 'react-redux'
import { optimizeImageUrl as buildOptimizedImageUrl } from "@/lib/imageOptimizer"

const BestSelling = ({ config }) => {
  const products = useSelector(state => state.product.list)
  const [selectedProduct, setSelectedProduct] = useState(null)
  const displayQuantity = 8

  const getImageSource = (image) => {
    if (!image) return ''
    if (typeof image === 'string') return image
    if (typeof image === 'object') return image.src || image.default || ''
    return ''
  }

  const optimize = (src) => {
    if (typeof src !== 'string' || !src) return ''
    return buildOptimizedImageUrl(src, { width: 600 })
  }

  const normalizeImages = useCallback((images) => {
    if (!Array.isArray(images)) return []
    return images
      .map(getImageSource)
      .filter(Boolean)
      .map(optimize)
  }, [])

  const normalizedProducts = useMemo(() => products.map(p => ({
    ...p,
    images: normalizeImages(p.images),
  })), [products, normalizeImages])

  const getSortByAvgRating = () => {
    const recentIds = new Set(
      [...normalizedProducts]
        .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
        .slice(0, displayQuantity)
        .map(p => p.id)
    )
    const nonRecent = normalizedProducts.filter(p => !recentIds.has(p.id))
    if (nonRecent.length === 0) {
      return normalizedProducts.slice().sort((a, b) => {
        const aAvg = a.rating?.length ? a.rating.reduce((sum, r) => sum + r.rating, 0) / a.rating.length : 0
        const bAvg = b.rating?.length ? b.rating.reduce((sum, r) => sum + r.rating, 0) / b.rating.length : 0
        return bAvg - aAvg
      }).slice(0, displayQuantity)
    }
    return nonRecent
      .sort((a, b) => {
        const aAvg = a.rating?.length ? a.rating.reduce((sum, r) => sum + r.rating, 0) / a.rating.length : 0
        const bAvg = b.rating?.length ? b.rating.reduce((sum, r) => sum + r.rating, 0) / b.rating.length : 0
        return bAvg - aAvg
      })
      .slice(0, displayQuantity)
  }

  const getDisplayProducts = () => {
    const featured = config?.featuredProducts || config?.featured
    if (featured?.length) {
      return featured.map(fp => {
        const match = normalizedProducts.find(p => p.id === fp.id)
        if (match) {
          const merged = { ...match, ...fp }
          merged.images = normalizeImages(fp.images).length ? normalizeImages(fp.images) : match.images
          return merged
        }
        return { ...fp, images: normalizeImages(fp.images) }
      })
    }
    return getSortByAvgRating()
  }

  const displayProducts = getDisplayProducts()

  if (displayProducts.length === 0 && normalizedProducts.length > 0) {
    return (
      <div className='px-6 my-30 max-w-6xl mx-auto'>
        <Title title='Best Selling' description={`Showing 0 of ${normalizedProducts.length} products`} href='/shop' />
      </div>
    )
  }

  return (
    <div className='px-6 my-30 max-w-6xl mx-auto'>
      <Title title='Best Selling' description={`Showing ${displayProducts.length < displayQuantity ? displayProducts.length : displayQuantity} of ${normalizedProducts.length} products`} href='/shop' />
      <div className='mt-12 grid grid-cols-2 sm:flex flex-wrap gap-6 xl:gap-12'>
        {displayProducts.map((product, index) => (
          <ProductCard
            key={product.id || index}
            product={product}
            interactive={false}
            showPrice={false}
            onClick={() => setSelectedProduct(product)}
          />
        ))}
      </div>
      {selectedProduct && (
        <InfoModal product={selectedProduct} onClose={() => setSelectedProduct(null)} />
      )}
    </div>
  )
}

export default BestSelling