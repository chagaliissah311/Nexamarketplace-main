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

  const getSortByAvgRating = () => {
    return products.slice().sort((a, b) => {
      const aAvg = a.rating?.length ? a.rating.reduce((sum, r) => sum + r.rating, 0) / a.rating.length : 0;
      const bAvg = b.rating?.length ? b.rating.reduce((sum, r) => sum + r.rating, 0) / b.rating.length : 0;
      return bAvg - aAvg;
    }).slice(0, displayQuantity)
  }

  const getDisplayProducts = () => {
    if (config?.featuredProducts && config.featuredProducts.length > 0) {
      return config.featuredProducts.map(fp => {
        const match = products.find(p => p.id === fp.id)
        return match ? { ...match, ...fp } : fp
      })
    }
    return getSortByAvgRating()
  }

  const displayProducts = useFallback ? getSortByAvgRating() : getDisplayProducts()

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
      <div className='mt-12 grid grid-cols-2 sm:flex flex-wrap gap-6 xl:gap-12'>
        {displayProducts.map((product, index) => (
          <ProductCard key={product.id || index} product={product} />
        ))}
      </div>
    </div>
  )
}

export default BestSelling