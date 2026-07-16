'use client'
import Image from "next/image"
import Link from "next/link"
import { ArrowRightIcon } from "lucide-react"
import { assets } from '@/assets/assets'

const CommunityResources = () => {
  return (
    <section className="relative overflow-hidden py-24 bg-slate-950 text-white">
      <div className="absolute inset-0 pointer-events-none">
        <div className="hero-bg-layer layer-1">
          <Image src={assets.community1} alt="Community resources background" fill className="object-cover" priority={false} />
        </div>
        <div className="hero-bg-layer layer-2">
          <Image src={assets.community2} alt="Community resources background" fill className="object-cover" priority={false} />
        </div>
        <div className="hero-bg-layer layer-3">
          <Image src={assets.community3} alt="Community resources background" fill className="object-cover" priority={false} />
        </div>
        <div className="hero-bg-layer layer-4">
          <Image src={assets.service_img9} alt="Community resources background" fill className="object-cover" priority={false} />
        </div>
        <div className="absolute inset-0 bg-slate-950/30" />
      </div>

      <div className="relative max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="min-h-[520px] flex flex-col justify-center">
          <p className="text-sm uppercase tracking-[0.35em] text-violet-300 font-semibold mb-4">
            Access Community Resources
          </p>
          <h2 className="text-4xl sm:text-5xl lg:text-6xl font-semibold leading-tight max-w-3xl">
            Find organizations, NGOs, and services dedicated to supporting your community goals.
          </h2>
          <p className="mt-6 max-w-2xl text-slate-300 text-lg sm:text-xl">
            Explore trusted resources and programs that help your business, creative work, and neighborhood thrive.
          </p>
          <div className="mt-10 flex flex-wrap gap-4">
            <Link href="/resources" className="inline-flex items-center justify-center rounded-full bg-white text-slate-950 px-8 py-4 text-base font-semibold shadow-2xl shadow-slate-950/20 transition hover:bg-slate-100">
              Explore Resources
            </Link>
          </div>
        </div>
      </div>
    </section>
  )
}

export default CommunityResources
