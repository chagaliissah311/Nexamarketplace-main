'use client'
import { assets } from '@/assets/assets'
import { ArrowRightIcon, ChevronRightIcon } from 'lucide-react'
import Image from 'next/image'
import React from 'react'
import CategoriesMarquee from './CategoriesMarquee'

const Hero = () => {

    const currency = process.env.NEXT_PUBLIC_CURRENCY_SYMBOL || 'Kshs'

    return (
        <div className='mx-6'>
            <div className='flex max-xl:flex-col gap-8 max-w-7xl mx-auto my-10'>
                <div className='relative flex-1 flex flex-col bg-green-200 rounded-3xl xl:min-h-100 group'>
                    <div className='p-5 sm:p-16'>
                        <div className='inline-flex items-center gap-3 bg-green-300 text-green-600 pr-4 p-1 rounded-full text-xs sm:text-sm'>
                            <span className='bg-green-600 px-3 py-1 max-sm:ml-1 rounded-full text-white text-xs'>NEWS</span> Now entertaiment services at your finger tips <ChevronRightIcon className='group-hover:ml-2 transition-all' size={16} />
                        </div>
                        <h2 className='text-3xl sm:text-5xl leading-[1.2] my-3 font-medium bg-gradient-to-r from-slate-600 to-[#A0FF74] bg-clip-text text-transparent max-w-xs  sm:max-w-md'>
                           Nexa | Talent you'll love. Rates you'll trust.
                        </h2>
                        <div className='text-slate-800 text-sm font-medium mt-4 sm:mt-8'>
                            <p>Starts from</p>
                            <p className='text-3xl'>{currency}50,000</p>
                        </div>
                        <button className='bg-slate-800 text-white text-sm py-2.5 px-7 sm:py-5 sm:px-12 mt-4 sm:mt-10 rounded-md hover:bg-slate-900 hover:scale-103 active:scale-95 transition'>LEARN MORE</button>
                    </div>
<Image 
    className="absolute bottom-0 right-0 max-w-[50%] h-[100%] object-contain object-bottom pointer-events-none [mix-blend-mode:multiply] [filter:contrast(1.1)_brightness(1.05)]" 
    src={assets.hero_model_img3} 
    alt="Nexa Hero Model" 
/>
                </div>
                <div className='flex flex-col md:flex-row xl:flex-col gap-5 w-full xl:max-w-sm text-sm text-slate-600'>
    {/* 1. Added h-56 and items-stretch to force a fixed, controlled card height */}
    <div className='relative overflow-hidden flex-1 flex items-stretch justify-between w-full bg-orange-200 rounded-3xl p-6 px-8 group h-56'>
        
        {/* 2. Next.js image fills the boundary set by h-56 seamlessly */}
        <Image 
            src={assets.IMG_1065_jpg} 
            alt="Best products" 
            fill
            className="object-cover" 
            priority
        />

        {/* 3. Overlay to keep text readable */}
        <div className="absolute inset-0 bg-black/20 mix-blend-multiply pointer-events-none" />

        {/* 4. Text container aligned to distribute top/bottom using justify-between */}
        <div className='relative z-10 flex flex-col justify-between h-full w-full'>
            <div>
                <p className='text-3xl font-bold text-white drop-shadow-md max-w-40 leading-tight'>
                    Modern dance
                </p>
            </div>
            <div>
                <p className='flex items-center gap-1 text-white font-semibold drop-shadow-sm cursor-pointer w-fit'>
                    View more <ArrowRightIcon className='group-hover:ml-2 transition-all' size={18} /> 
                </p>
            </div>
        </div>

    </div>

                <div className='relative overflow-hidden flex-1 flex items-stretch justify-between w-full bg-blue-200 rounded-3xl p-6 px-8 group h-56'>
    
    {/* 1. Background Image configured to span the entire card container */}
    <Image 
        src={assets.IMG_1115_jpg} 
        alt="20% discounts" 
        fill
        className="object-cover" 
        priority
    />

    {/* 2. Dark overlay layer to ensure your text stands out cleanly over the photo */}
    <div className="absolute inset-0 bg-black/20 mix-blend-multiply pointer-events-none" />

    {/* 3. Text layout moved to a higher z-index layer */}
    <div className='relative z-10 flex flex-col justify-between h-full w-full'>
        <div>
            <p className='text-3xl font-bold text-white drop-shadow-md max-w-40 leading-tight'>
                Theatre play
            </p>
        </div>
        <div>
            <p className='flex items-center gap-1 text-white font-semibold drop-shadow-sm cursor-pointer w-fit'>
                View more <ArrowRightIcon className='group-hover:ml-2 transition-all' size={18} /> 
            </p>
        </div>
    </div>

</div> {/* Closes the card container */}

{/* The trailing closing tags and marquee component continue outside the card layer cleanly */}
            </div>
        </div>
        <CategoriesMarquee />
    </div>

    )
}

export default Hero