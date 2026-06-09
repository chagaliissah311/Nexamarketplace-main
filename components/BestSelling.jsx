'use client'
import { useState, useEffect } from 'react'
import Title from './Title'
import ProductCard from './ProductCard'
import { useSelector } from 'react-redux'

const BestSelling = () => {
  const [config, setConfig] = useState(null)
  const [useFallback, setUseFallback] = useState(false)
  const products = useSelector(state => state.product.list)
  const displayQuantity = 8

  useEffect(() => {
    fetch('/api/homepage')
      .then(r => r.ok ? r.json() : Promise.reject())
      .then(data => setConfig(data))
      .catch(() => setUseFallback(true))
  }, [])

  // Use admin-configured featured products if available, otherwise fall back to Redux
  const getDisplayProducts = () => {
    if (config?.featuredProducts && config.featuredProducts.length > 0) {
      // Merge admin config with Redux data (in case full product details are needed)
      return config.featuredProducts.map(fp => {
        const match = products.find(p => p.id === fp.id)
        return match ? { ...match, ...fp } : fp
      })
    }
    // Fallback to current behavior
    return products.slice().sort((a, b) => b.rating.length - a.rating.length).slice(0, displayQuantity)
  }

  const displayProducts = useFallback ? products.slice().sort((a, b) => b.rating.length - a.rating.length).slice(0, displayQuantity) : getDisplayProducts()

  if (displayProducts.length === 0 && products.length > 0) {
    return (
      <div className='px-6 my-30 max-w-6xl mx-auto'>
        <Title title='Best Selling' description={`Showing 0 of ${products.length} products`} href='/shop' />
      </div>
    )
  }

  return (
    <div className='px-6 my-30 max-w-6xl mx-auto'>
      <Title title='Best Selling' description={`Showing ${displayProducts.length < displayQuantity ? displayProducts.length : displayQuantity} of ${products.length} products`} href='/shop' />
      <div className='mt-12  grid grid-cols-2 sm:flex flex-wrap gap-6 xl:gap-12'>
        {displayProducts.map((product, index) => (
          <ProductCard key={product.id || index} product={product} />
        ))}
      </div>
    </div>
  )
}

export default BestSelling