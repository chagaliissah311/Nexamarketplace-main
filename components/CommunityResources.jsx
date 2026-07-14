'use client'
import Image from "next/image"
import Link from "next/link"
import { ArrowRightIcon } from "lucide-react"
import { assets } from "@/assets/assets"

const CommunityResources = () => {
  return (
    <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16">
      <div className="flex flex-col md:flex-row items-center gap-8 md:gap-12">
        <div className="w-full md:w-1/2">
          <div className="relative aspect-video w-full overflow-hidden rounded-lg">
            <Image
              src={assets.service_img4}
              alt="Access Community Resources"
              fill
              className="object-cover"
            />
          </div>
        </div>
        <div className="w-full md:w-1/2 text-center md:text-left">
          <h2 className="text-2xl md:text-3xl font-bold text-gray-900 mb-4">
            Access Community Resources
          </h2>
          <p className="text-gray-600 mb-6 max-w-lg mx-auto md:mx-0">
            Find organizations, NGOs, and services dedicated to supporting your community and development goals.
          </p>
          <Link
            href="/resources"
            className="inline-flex items-center gap-2 bg-black hover:bg-gray-800 text-white font-medium px-6 py-3 rounded-md transition"
          >
            Explore Resources
            <ArrowRightIcon size={18} />
          </Link>
        </div>
      </div>
    </section>
  )
}

export default CommunityResources
