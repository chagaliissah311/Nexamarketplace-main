"use client"
import { useEffect, useRef } from 'react'
import Image from 'next/image'
import { assets } from '@/assets/assets'
import Link from 'next/link'
import { ArrowRightIcon } from 'lucide-react'

const AgricultureSection = () => {
  const containerRef = useRef(null)

  useEffect(() => {
    const el = containerRef.current
    if (!el) return
    const layers = el.querySelectorAll('.hero-bg-layer')
    let ticking = false

    const onScroll = () => {
      const scrollY = window.scrollY || 0
      if (!ticking) {
        window.requestAnimationFrame(() => {
          layers.forEach((layer, i) => {
            const speeds = [0.03, 0.02, 0.01, 0.005]
            const speed = speeds[i] ?? 0.01
            layer.style.transform = `translateY(${scrollY * speed}px)`
          })
          ticking = false
        })
        ticking = true
      }
    }

    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  return (
    <section className="relative overflow-hidden py-32 bg-slate-950 text-white mb-56">
      <div ref={containerRef} className="absolute inset-0 pointer-events-none">
        <div className="hero-bg-layer layer-1" style={{ willChange: 'transform' }}>
          <Image src={assets.agriculture2} alt="Agriculture background" fill className="object-cover" priority={false} />
        </div>
        <div className="hero-bg-layer layer-2" style={{ willChange: 'transform' }}>
          <Image src={assets.agriculture1} alt="Agriculture background" fill className="object-cover" priority={false} />
        </div>
        <div className="absolute inset-0 bg-black/25" />
      </div>

      <div className="relative max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="min-h-[560px] flex flex-col justify-center">
          <p className="text-sm uppercase tracking-[0.35em] text-emerald-300 font-semibold mb-4">
            Agriculture
          </p>
          <h3 className="text-4xl sm:text-5xl lg:text-6xl font-semibold leading-tight max-w-3xl">
            Grow your business with trusted agricultural suppliers and services.
          </h3>
          <p className="mt-6 max-w-2xl text-slate-300 text-lg sm:text-xl">
            Connect with growers, access inputs, and find reliable agri-services to scale production sustainably.
          </p>
          <div className="mt-10 flex flex-wrap gap-4">
            <Link href="/agriculture?source=hero" className="inline-flex items-center justify-center rounded-full bg-emerald-500 hover:bg-emerald-400 px-8 py-4 text-base font-semibold text-white shadow-2xl shadow-emerald-900/20 transition">
              Explore Agriculture
              <ArrowRightIcon className="ml-3" size={18} />
            </Link>
          </div>
        </div>
      </div>
    </section>
  )
}

export default AgricultureSection
