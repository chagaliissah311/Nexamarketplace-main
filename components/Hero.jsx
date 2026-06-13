"use client";

import { useState, useEffect, useCallback } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { assets } from '@/assets/assets'
import { ArrowRightIcon, ChevronRightIcon } from 'lucide-react'
import Image from 'next/image'
import React from 'react'
import CategoriesMarquee from './CategoriesMarquee'
import Link from 'next/link'

const variants = {
  enter: (direction) => ({
    rotateY: direction > 0 ? 45 : -45,
    opacity: 0,
    scale: 0.95,
    zIndex: 0,
  }),
  center: {
    rotateY: 0,
    opacity: 1,
    scale: 1,
    zIndex: 1,
  },
  exit: (direction) => ({
    rotateY: direction > 0 ? -45 : 45,
    opacity: 0,
    scale: 0.95,
    zIndex: 0,
  }),
}

const Hero = () => {
  const [current, setCurrent] = useState(0)
  const [direction, setDirection] = useState(1)
  const [isPaused, setIsPaused] = useState(false)
  const [config, setConfig] = useState(null)
  const [useFallback, setUseFallback] = useState(false)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    fetch('/api/homepage')
      .then(r => r.ok ? r.json() : Promise.reject())
      .then(data => {
        setConfig(data)
        setLoading(false)
      })
      .catch(() => {
        setUseFallback(true)
        setLoading(false)
      })
  }, [])

  const currency = process.env.NEXT_PUBLIC_CURRENCY_SYMBOL || 'Kshs'

  const slides = config?.heroSlides || [
    {
      id: 1,
      tag: 'NEWS',
      tagText: 'Now entertainment services at your finger tips',
      headline: "Nexa | Talent you'll love. Rates you'll trust.",
      price: '50,000',
      image: assets.hero_model_img3,
      bgColor: 'bg-green-200',
      tagBg: 'bg-green-300',
      tagTextColor: 'text-green-600',
      tagBadge: 'bg-green-600',
      gradientFrom: 'from-slate-600',
      gradientTo: 'to-[#A0FF74]',
    },
    {
      id: 2,
      tag: 'NEW',
      tagText: 'Support the 2027 vision',
      headline: 'Leadership that delivers.',
      image: assets.gavanor_img,
      bgColor: 'bg-blue-200',
      tagBg: 'bg-blue-300',
      tagTextColor: 'text-blue-600',
      tagBadge: 'bg-blue-600',
      gradientFrom: 'from-slate-600',
      gradientTo: 'to-blue-400',
    },
    {
      id: 3,
      tag: 'TRENDING',
      tagText: 'Live bands now available for booking',
      headline: 'Live music. Unforgettable moments.',
      price: '75,000',
      image: assets.vocal_img3,
      bgColor: 'bg-purple-200',
      tagBg: 'bg-purple-300',
      tagTextColor: 'text-purple-600',
      tagBadge: 'bg-purple-600',
      gradientFrom: 'from-slate-600',
      gradientTo: 'to-purple-400',
    },
  ]

  const paginate = useCallback((newDirection) => {
    setDirection(newDirection)
    setCurrent((prev) => {
      if (newDirection > 0) {
        return (prev + 1) % slides.length
      }
      return prev === 0 ? slides.length - 1 : prev - 1
    })
  }, [slides.length])

  const goToSlide = (index) => {
    setDirection(index > current ? 1 : -1)
    setCurrent(index)
  }

  useEffect(() => {
    if (isPaused || slides.length === 0) return
    const timer = setInterval(() => paginate(1), 6000)
    return () => clearInterval(timer)
  }, [isPaused, paginate, slides.length])

  if (loading || slides.length === 0) {
    return (
      <div className='mx-6'>
        <div className='flex max-xl:flex-col gap-8 max-w-7xl mx-auto my-10'>
          <div className='relative flex-1 flex flex-col rounded-3xl min-h-[400px] sm:min-h-[450px] md:h-[500px] group bg-gray-200 animate-pulse' />
        </div>
      </div>
    )
  }

  const slide = slides[current]

  return (
    <div className='mx-6'>
      <div className='flex max-xl:flex-col gap-8 max-w-7xl mx-auto my-10'>
        
        {/* Main Hero with 3D Book Page Turn */}
        <div 
          className='relative flex-1 flex flex-col rounded-3xl min-h-[400px] sm:min-h-[450px] md:h-[500px] group'
          style={{ perspective: '1500px' }}
          onMouseEnter={() => setIsPaused(true)}
          onMouseLeave={() => setIsPaused(false)}
        >
          <AnimatePresence initial={false} mode="wait" custom={direction}>
            <motion.div
              key={slide.id}
              custom={direction}
              variants={variants}
              initial="enter"
              animate="center"
              exit="exit"
              transition={{ 
                duration: 0.8, 
                ease: [0.4, 0, 0.2, 1] 
              }}
              style={{
                transformOrigin: 'left center',
                backfaceVisibility: 'hidden',
                transformStyle: 'preserve-3d',
              }}
              className={`absolute inset-0 flex flex-col ${slide.bgColor} rounded-3xl overflow-hidden`}
            >
              <div className='p-5 sm:p-16 relative z-10'>
                {/* Tag Pill */}
                <div className={`inline-flex items-center gap-3 ${slide.tagBg} ${slide.tagTextColor} pr-4 p-1 rounded-full text-xs sm:text-sm`}>
                  <span className={`${slide.tagBadge} px-3 py-1 max-sm:ml-1 rounded-full text-white text-xs`}>
                    {slide.tag}
                  </span>
                  {slide.tagText}
                  <ChevronRightIcon className='group-hover:ml-2 transition-all' size={16} />
                </div>

                {/* Headline */}
                <h2 className={`text-3xl sm:text-5xl leading-[1.2] my-3 font-medium bg-gradient-to-r ${slide.gradientFrom} ${slide.gradientTo} bg-clip-text text-transparent max-w-xs sm:max-w-md`}>
                  {slide.headline}
                </h2>

                {/* Price */}
                <div className='text-slate-800 text-sm font-medium mt-4 sm:mt-8'>
                  <p>Kiongozi wa vijanaa</p>
                  <p className='text-3xl'>Tuko Kadi #TUTAM</p>
                </div>

                {/* CTA - Dynamic link using slide.id */}
                <Link 
                  href={`/items/${slide.id}`} 
                  className='inline-block bg-slate-800 text-white text-sm py-2.5 px-7 sm:py-5 sm:px-12 mt-6 sm:mt-16 rounded-md hover:bg-slate-900 hover:scale-103 active:scale-95 transition md:pb-10'
                >
                  LEARN MORE
                </Link>
              </div>

              {/* Hero Image */}
              <div className="absolute top-0 right-0 w-[45%] sm:w-[50%] h-full overflow-hidden">
                <Image 
                  fill
                  className="object-cover object-top pointer-events-none [mix-blend-mode:multiply] [filter:contrast(1.1)_brightness(1.05)]" 
                  src={slide.image} 
                  alt="Nexa Hero Model" 
                />
              </div>

              {/* Book shadow overlay for depth */}
              <div 
                className="absolute inset-0 pointer-events-none z-20 rounded-3xl"
                style={{
                  background: 'linear-gradient(to right, rgba(0,0,0,0.08) 0%, transparent 15%, transparent 85%, rgba(0,0,0,0.08) 100%)'
                }}
              />
            </motion.div>
          </AnimatePresence>

          {/* Navigation Arrows */}
          <button
            onClick={() => paginate(-1)}
            className="absolute left-3 top-1/2 -translate-y-1/2 z-30 w-10 h-10 bg-white/80 backdrop-blur-sm rounded-full flex items-center justify-center text-slate-800 hover:bg-white transition shadow-lg opacity-0 group-hover:opacity-100"
            aria-label="Previous page"
          >
            ‹
          </button>
          <button
            onClick={() => paginate(1)}
            className="absolute right-3 top-1/2 -translate-y-1/2 z-30 w-10 h-10 bg-white/80 backdrop-blur-sm rounded-full flex items-center justify-center text-slate-800 hover:bg-white transition shadow-lg opacity-0 group-hover:opacity-100"
            aria-label="Next page"
          >
            ›
          </button>

          {/* Page Indicators (Dots) */}
          <div className="absolute bottom-4 left-1/2 -translate-x-1/2 flex items-center gap-2 z-30">
            {slides.map((_, idx) => (
              <button
                key={idx}
                onClick={() => goToSlide(idx)}
                className={`transition-all duration-500 rounded-full ${
                  idx === current 
                    ? 'w-8 h-2 bg-slate-800' 
                    : 'w-2 h-2 bg-slate-500/50 hover:bg-slate-700'
                }`}
                aria-label={`Go to slide ${idx + 1}`}
              />
            ))}
          </div>

          {/* Page Progress Bar */}
          <div className="absolute bottom-0 left-0 right-0 h-1 bg-slate-300/30 z-30 rounded-b-3xl overflow-hidden">
            <motion.div
              className="h-full bg-slate-800"
              initial={{ width: '0%' }}
              animate={{ width: isPaused ? '0%' : '100%' }}
              transition={{ duration: 6, ease: 'linear' }}
              key={current}
            />
          </div>
        </div>

        {/* Side Cards - Static */}
        <div className='flex flex-col md:flex-row xl:flex-col gap-5 w-full xl:max-w-sm text-sm text-slate-600'>
          
          {/* Card 1 - Modern Dance */}
          <div className='relative overflow-hidden flex-1 flex items-stretch justify-between w-full bg-orange-200 rounded-3xl p-6 px-8 group h-56'>
            <Image 
              src={assets.IMG_1065_jpg} 
              alt="Best products" 
              fill
              className="object-cover" 
              priority
            />
            <div className="absolute inset-0 bg-black/20 mix-blend-multiply pointer-events-none" />
            <div className='relative z-10 flex flex-col justify-between h-full w-full'>
              <div>
                <p className='text-3xl font-bold text-white drop-shadow-md max-w-40 leading-tight'>
                  Modern dance
                </p>
              </div>
              <div>
                <Link href="/items/modern-dance" className='flex items-center gap-1 text-white font-semibold drop-shadow-sm cursor-pointer w-fit group'>
                  View more <ArrowRightIcon className='group-hover:ml-2 transition-all' size={18} /> 
                </Link>
              </div>
            </div>
          </div>

          {/* Card 2 - Theatre Play - Fixed to use dynamic slide index */}
          <div className='relative overflow-hidden flex-1 flex items-stretch justify-between w-full bg-blue-200 rounded-3xl p-6 px-8 group h-56'>
            <Image 
              src={assets.IMG_1115_jpg} 
              alt="20% discounts" 
              fill
              className="object-cover" 
              priority
            />
            <div className="absolute inset-0 bg-black/20 mix-blend-multiply pointer-events-none" />
            <div className='relative z-10 flex flex-col justify-between h-full w-full'>
              <div>
                <p className='text-3xl font-bold text-white drop-shadow-md max-w-40 leading-tight'>
                  Theatre play
                </p>
              </div>
              <div className="pt-4 sm:pt-6 block w-full">
                <Link 
                  href={`/items/${slides[1]?.id || 2}`} 
                  className='inline-flex items-center text-white text-sm font-semibold hover:underline transition gap-1'
                >
                  <span>View more</span>
                  <span>&rarr;</span>
                </Link>
              </div>
            </div>
          </div>
        </div>
      </div>

      <CategoriesMarquee />
    </div>
  )
}

export default Hero
