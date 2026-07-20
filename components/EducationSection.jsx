import Link from 'next/link'
import Image from 'next/image'
import { assets } from '@/assets/assets'

const EducationSection = () => {
  return (
    <section className="relative overflow-hidden py-24 bg-slate-950 text-white">
      <div className="absolute inset-0 pointer-events-none">
        <div className="hero-bg-layer layer-1">
          <Image src={assets.school1} alt="Education background" fill className="object-cover" priority={false} />
        </div>
        <div className="hero-bg-layer layer-2">
          <Image src={assets.school2} alt="Education background" fill className="object-cover" priority={false} />
        </div>
        <div className="hero-bg-layer layer-3">
          <Image src={assets.school3} alt="Education background" fill className="object-cover" priority={false} />
        </div>
        <div className="hero-bg-layer layer-4">
          <Image src={assets.Document_folder} alt="Education background" fill className="object-cover" priority={false} />
        </div>
        <div className="absolute inset-0 bg-slate-950/30" />
      </div>

      <div className="relative max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="min-h-[520px] flex flex-col justify-center">
          <p className="text-sm uppercase tracking-[0.35em] text-violet-300 font-semibold mb-4">
            Education & Schools
          </p>
          <h3 className="text-4xl sm:text-5xl lg:text-6xl font-semibold leading-tight max-w-3xl">
            Discover local schools, courses and learning resources to help you grow.
          </h3>
          <p className="mt-6 max-w-2xl text-slate-300 text-lg sm:text-xl">
            Access trusted education services and learning support for students, teachers, and families.
          </p>
          <div className="mt-10 flex flex-wrap gap-4">
            <Link href="/education/listing" className="inline-flex items-center justify-center rounded-full bg-violet-500 hover:bg-violet-400 px-8 py-4 text-base font-semibold text-white shadow-2xl shadow-violet-900/20 transition">
              Find Schools
            </Link>
          </div>
        </div>
      </div>
    </section>
  )
}

export default EducationSection
