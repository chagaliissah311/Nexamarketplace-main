'use client'
import Image from "next/image"
import Link from "next/link"
import { assets } from "@/assets/assets"
import { ArrowRightIcon } from "lucide-react"

const HeroSimple = () => {
  return (
    <section className="relative h-[500px] md:h-[600px] w-full overflow-hidden">
      <Image
        src={assets.service_img1}
        alt="Hero background"
        fill
        className="object-cover"
        priority
      />
      <div className="absolute inset-0 bg-black/50" />
      <div className="relative z-10 flex flex-col items-center justify-center h-full text-center text-white px-4">
        <h1 className="text-3xl md:text-5xl lg:text-6xl font-bold max-w-4xl leading-tight">
          Discover local businesses, connect with opportunities, and support regional growth with Nexa Africa.
        </h1>
        <div className="flex flex-col sm:flex-row gap-4 mt-8">
          <Link
            href="/shop"
            className="bg-purple-600 hover:bg-purple-700 text-white font-medium px-8 py-3 rounded-md transition"
          >
            Shop Now
          </Link>
          <Link
            href="/about"
            className="border border-white hover:bg-white hover:text-black text-white font-medium px-8 py-3 rounded-md transition"
          >
            Learn More
          </Link>
        </div>
      </div>
    </section>
  )
}

export default HeroSimple
