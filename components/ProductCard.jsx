'use client'
import { StarIcon } from 'lucide-react'
import Image from 'next/image'
import Link from 'next/link'
import React from 'react'

const ProductCard = ({ product }) => {

    const currency = process.env.NEXT_PUBLIC_CURRENCY_SYMBOL || 'kshs'

    // calculate the average rating of the product
    const rating = product.rating && product.rating.length > 0 
        ? Math.round(product.rating.reduce((acc, curr) => acc + curr.rating, 0) / product.rating.length)
        : 0

    return (
        <Link href={`/product/${product.id}`} className='group max-xl:mx-auto block w-full sm:w-60'>
            <div className='bg-[#F5F5F5] w-full aspect-square sm:h-64 rounded-lg overflow-hidden relative'>
                <Image 
                    width={500} 
                    height={500} 
                    className='w-full h-full object-cover object-center group-hover:scale-110 transition duration-300' 
                    src={product.images?.[0] || "/placeholder.png"} 
                    alt={product.name} 
                />
            </div>
            <div className='flex justify-between gap-3 text-sm text-slate-800 pt-3 max-w-60'>
                <div>
                    <p className='font-medium line-clamp-2'>{product.name}</p>
                    <div className='flex mt-1'>
                            {Array(5).fill('').map((_, index) => (
                                <StarIcon key={index} className='w-3 h-3 sm:w-3.5 sm:h-3.5 md:w-4 md:h-4 text-transparent' fill={rating >= index + 1 ? "#00C950" : "#D1D5DB"} />
                            ))}
                    </div>
                </div>
                <p className='font-bold'>{currency}{product.price}</p>
            </div>
        </Link>
    )
}

export default ProductCard