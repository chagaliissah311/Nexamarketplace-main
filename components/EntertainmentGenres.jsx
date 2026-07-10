'use client'
import { useState, useEffect } from 'react'
import Title from './Title'
import ProductCard from './ProductCard'
import InfoModal from './InfoModal'
import { useSelector } from 'react-redux'
import Link from 'next/link'

const EntertainmentGenres = () => {
  const [config, setConfig] = useState(null)
  const [useFallback, setUseFallback] = useState(false)
  const [selectedProduct, setSelectedProduct] = useState(null)
  const products = useSelector(state => state.product.list)
  const displayQuantity = 5

  useEffect(() => {
    fetch('/api/homepage')
      .then(r => r.ok ? r.json() : Promise.reject())
      .then(data => setConfig(data))
      .catch(() => setUseFallback(true))
  }, [])

  const genreIds = config?.entertainmentGenres || []
  const genreNames = config?.categories || []
  const filteredProducts = genreIds.length
    ? products.filter(p => genreIds.includes(p.id)).slice(0, displayQuantity)
    : []
  const displayProducts = useFallback || genreIds.length === 0 || filteredProducts.length === 0
    ? products.slice().sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt)).slice(0, displayQuantity)
    : filteredProducts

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

      <div className='flex flex-wrap gap-3 justify-center mb-10'>
        {genreNames.map((genre) => (
          <Link
            key={genre}
            href={`/categories/${genre.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`}
            className='px-5 py-2 bg-slate-100 rounded-full text-slate-600 text-sm hover:bg-orange-500 hover:text-white transition-all duration-300'
          >
            {genre}
          </Link>
        ))}
      </div>

      <div className='mt-12 grid grid-cols-2 sm:flex flex-wrap gap-6 justify-between'>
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

export default EntertainmentGenres
