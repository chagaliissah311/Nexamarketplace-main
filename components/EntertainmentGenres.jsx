'use client'
import { useState, useEffect } from 'react'
import Title from './Title'
import ProductCard from './ProductCard'
import { useSelector } from 'react-redux'

const LatestProducts = () => {
  const [config, setConfig] = useState(null)
  const [useFallback, setUseFallback] = useState(false)
  const products = useSelector(state => state.product.list)
  const displayQuantity = 5

  useEffect(() => {
    fetch('/api/homepage')
      .then(r => r.ok ? r.json() : Promise.reject())
      .then(data => setConfig(data))
      .catch(() => setUseFallback(true))
  }, [])

  const genreIds = config?.entertainmentGenres || []
  const displayProducts = useFallback || genreIds.length === 0
    ? products.slice().sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt)).slice(0, displayQuantity)
    : products.filter(p => genreIds.includes(p.id)).slice(0, displayQuantity)

  if (displayProducts.length === 0 && products.length > 0) {
    return (
      <div className='px-6 my-30 max-w-6xl mx-auto'>
        <Title title='Entertainment Genres' description={`Showing 0 of ${products.length} products`} href='/shop' />
      </div>
    )
  }

  return (
    <div className='px-6 my-30 max-w-6xl mx-auto'>
      <Title title='Entertainment Genres' description={`Showing ${displayProducts.length < displayQuantity ? displayProducts.length : displayQuantity} of ${products.length} products`} href='/shop' />
      <div className='mt-12 grid grid-cols-2 sm:flex flex-wrap gap-6 justify-between'>
        {displayProducts.map((product, index) => (
          <ProductCard key={product.id || index} product={product} />
        ))}
      </div>
    </div>
  )
}

export default LatestProducts