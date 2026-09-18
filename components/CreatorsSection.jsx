import Image from 'next/image'
import Link from 'next/link'
import { assets } from '@/assets/assets'

const CreatorsSection = () => {
  return (
    <section className="relative overflow-hidden py-24 bg-slate-950 text-white">
      <div className="absolute inset-0 pointer-events-none">
        <div className="hero-bg-layer layer-1">
          <Image src={assets.dance_img1} alt="Creators background" fill className="object-cover" priority={false} />
        </div>
        <div className="hero-bg-layer layer-2">
          <Image src={assets.Live_music_img} alt="Creators background" fill className="object-cover" priority={false} />
        </div>
        <div className="hero-bg-layer layer-3">
          <Image src={assets.theatre_img} alt="Creators background" fill className="object-cover" priority={false} />
        </div>
        <div className="hero-bg-layer layer-4">
          <Image src={assets.vocal_img1} alt="Creators background" fill className="object-cover" priority={false} />
        </div>
        <div className="absolute inset-0 bg-slate-950/30" />
      </div>

      <div className="relative max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="min-h-[520px] flex flex-col justify-center">
          <p className="text-sm uppercase tracking-[0.35em] text-violet-300 font-semibold mb-4">
            Creators & Talent
          </p>
          <h3 className="text-4xl sm:text-5xl lg:text-6xl font-semibold leading-tight max-w-3xl">
            Find dancers, musicians, writers and multimedia creators. Join the community and showcase your work.
          </h3>
          <p className="mt-6 max-w-2xl text-slate-300 text-lg sm:text-xl">
            Discover and collaborate with verified creative talent across art, film, music, events and more.
          </p>

          <div className="mt-10 flex flex-wrap gap-4">
            <Link href="/creators" className="inline-flex items-center justify-center rounded-full bg-white text-slate-950 px-8 py-4 text-base font-semibold shadow-2xl shadow-slate-950/20 transition hover:bg-slate-100">
              Discover Creators
            </Link>
            <Link href="/creators/join" className="inline-flex items-center justify-center rounded-full bg-violet-500 hover:bg-violet-400 px-8 py-4 text-base font-semibold text-white shadow-2xl shadow-violet-900/20 transition">
              Join Creators
            </Link>
            <Link href="/events" className="inline-flex items-center justify-center rounded-full bg-amber-500 hover:bg-amber-400 px-8 py-4 text-base font-semibold text-white shadow-2xl shadow-amber-900/20 transition">
              🎫 Explore Events & Tickets
            </Link>
          </div>
        </div>
      </div>
    </section>
  )
}

export default CreatorsSection
