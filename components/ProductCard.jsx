'use client'
import { StarIcon } from 'lucide-react'
import Image from 'next/image'
import React from 'react'
import { formatCategoryLabel, formatPrice } from '@/lib/storefrontFormatting'

const ProductCard = ({ product, interactive = true, showPrice = true, onClick }) => {

    const currency = process.env.NEXT_PUBLIC_CURRENCY_SYMBOL || 'kshs'
    const safePrice = Number(product?.price)
    const displayPrice = Number.isFinite(safePrice) ? `${currency}${safePrice.toLocaleString()}` : formatPrice(product?.price)
    const categoryLabel = product?.category ? formatCategoryLabel(product.category) : 'Marketplace'
    const productName = product?.name || 'Untitled listing'

    // calculate the average rating of the product
    const rating = product.rating && product.rating.length > 0 
        ? Math.round(product.rating.reduce((acc, curr) => acc + curr.rating, 0) / product.rating.length)
        : 0

    const resolveImageSource = (image) => {
        if (!image) return ''
        if (typeof image === 'string') return image
        if (typeof image === 'object') return image.src || image.default || ''
        return ''
    }

    const imageSrc = resolveImageSource(product.images?.[0])
    const imageAlt = product.imageAlt || product.name || 'Product image'

    const content = (
        <>
            <div className='bg-[#F5F5F5] w-full aspect-square sm:h-64 rounded-lg overflow-hidden relative'>
                {imageSrc ? (
                    <Image 
                        width={500} 
                        height={500} 
                        sizes="(max-width: 639px) calc((100vw - 72px) / 2), 240px"
                        className='absolute inset-0 h-full w-full object-cover object-center transition duration-300' 
                        src={imageSrc} 
                        alt={imageAlt}
                        loading="lazy"
                        onError={(e) => {
                            e.target.src = '/placeholder.png'
                        }}
                    />
                ) : (
                    <div className='w-full h-full flex items-center justify-center bg-slate-200'>
                        <span className='text-slate-600 text-sm'>No image available</span>
                    </div>
                )}
            </div>
            <div className='flex justify-between gap-3 text-sm text-slate-800 pt-3 max-w-60'>
                <div className='min-w-0 flex-1'>
                    <p className='font-medium line-clamp-2'>{productName}</p>
                    <p className='mt-1 text-[11px] uppercase tracking-[0.14em] text-slate-600'>{categoryLabel}</p>
                    <div className='flex mt-1'>
                            {Array(5).fill('').map((_, index) => (
                                <StarIcon key={index} className='w-3 h-3 sm:w-3.5 sm:h-3.5 md:w-4 md:h-4 text-transparent' fill={rating >= index + 1 ? "#00C950" : "#D1D5DB"} />
                            ))}
                    </div>
                </div>
                {showPrice ? <p className='font-bold whitespace-nowrap'>{displayPrice}</p> : <div className='text-sm text-slate-500 italic'>Info</div>}
            </div>
        </>
    )

    if (!interactive) {
        return (
            <button
                type='button'
                onClick={onClick}
                className='group max-xl:mx-auto block w-full sm:w-60 text-left'
            >
                {content}
            </button>
        )
    }

    return (
        <a data-testid='product-card' href={`/product/${product.id}`} className='group max-xl:mx-auto block w-full sm:w-60'>
            {content}
        </a>
    )
}

export default ProductCard
