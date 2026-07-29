'use client'
import { StarIcon } from 'lucide-react'
import Image from 'next/image'
import React from 'react'
import { getLocalFallback } from '@/lib/imageOptimizer'

const ProductCard = ({ product, interactive = true, showPrice = true, onClick }) => {
    const currency = process.env.NEXT_PUBLIC_CURRENCY_SYMBOL || 'kshs'

    const rating = product.rating && product.rating.length > 0
        ? Math.round(product.rating.reduce((acc, curr) => acc + curr.rating, 0) / product.rating.length)
        : 0

    const resolveImageSource = (image) => {
        if (!image) return ''
        if (typeof image === 'string') return image
        if (typeof image === 'object') return image.src || image.default || ''
        return ''
    }

    const localizeNextImage = (src) => {
        if (!src || typeof src !== 'string') return src;
        if (!src.startsWith('/')) return src;
        if (src.startsWith('/_next/static/media/')) {
            const filename = src.split('/').pop() || '';
            const stripped = filename.replace(/\.[^.]+$/, '');
            return `/images/${stripped}.jpeg`;
        }
        return src;
    }

    const fallbackChain = (src) => {
        const candidates = [src];
        const fallback1 = getLocalFallback(src);
        if (fallback1 && fallback1 !== src) candidates.push(fallback1);
        const localized = localizeNextImage(src);
        if (localized && localized !== src) candidates.push(localized);
        if (!candidates.includes('/placeholder.png')) candidates.push('/placeholder.png');
        return candidates;
    }

    const imageSrc = resolveImageSource(product.images?.[0])
    const imageAlt = product.imageAlt || product.name || 'Product image'
    const priceLabel = Number(product.price || 0).toLocaleString()

    const content = (
        <>
            <div className='relative aspect-square w-full overflow-hidden rounded-2xl border border-slate-200 bg-slate-50'>
                {imageSrc ? (
                    <Image
                        width={500}
                        height={500}
                        sizes='(max-width: 768px) 100vw, 25vw'
                        className='absolute inset-0 h-full w-full object-cover object-center transition duration-300 group-hover:scale-105'
                        src={imageSrc}
                        alt={imageAlt}
                        loading='lazy'
                        onError={(e) => {
                            const candidates = fallbackChain(e.currentTarget.src);
                            const next = candidates.find(c => c !== e.currentTarget.src) || '/placeholder.png';
                            e.currentTarget.src = next;
                        }}
                    />
                ) : (
                    <div className='flex h-full w-full items-center justify-center bg-slate-200'>
                        <span className='text-sm text-slate-500'>No image available</span>
                    </div>
                )}
            </div>
            <div className='flex items-start justify-between gap-3 pt-3 text-sm text-slate-800'>
                <div className='min-w-0 flex-1'>
                    <p className='line-clamp-2 font-semibold text-slate-900'>{product.name}</p>
                    <div className='mt-1 flex items-center gap-1'>
                        {Array(5).fill('').map((_, index) => (
                            <StarIcon
                                key={index}
                                className='h-3.5 w-3.5 sm:h-4 sm:w-4'
                                fill={rating >= index + 1 ? '#00C950' : '#D1D5DB'}
                                stroke={rating >= index + 1 ? '#00C950' : '#D1D5DB'}
                            />
                        ))}
                    </div>
                </div>
                {showPrice ? (
                    <p className='shrink-0 font-bold text-slate-900'>{currency}{priceLabel}</p>
                ) : (
                    <div className='shrink-0 text-sm italic text-slate-500'>Info</div>
                )}
            </div>
        </>
    )

    if (!interactive) {
        return (
            <button
                type='button'
                onClick={onClick}
                className='group mx-auto block w-full max-w-[15rem] text-left sm:w-60'
            >
                {content}
            </button>
        )
    }

    return (
        <a href={`/product/${product.id}`} className='group mx-auto block w-full max-w-[15rem] rounded-2xl border border-slate-200 bg-white p-3 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md sm:w-60'>
            {content}
        </a>
    )
}

export default ProductCard