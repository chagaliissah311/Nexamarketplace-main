'use client'
import Image from "next/image"
import Link from "next/link"
import { ArrowRightIcon } from "lucide-react"
import { assets } from "@/assets/assets"

const categories = [
  {
    id: 1,
    title: "Business & Stores",
    description: "Access a wide range of commerce tools, marketplace listings, and business support services.",
    image: assets.service_img1,
    href: "/categories/business",
    buttonText: "Discover Business",
    buttonColor: "bg-black hover:bg-gray-800",
  },
  {
    id: 2,
    title: "Creators & Talent",
    description: "Showcase your talents, find collaborators, and grow your creative brand within the community.",
    image: assets.service_img2,
    href: "/categories/creators",
    buttonText: "Join Creators",
    buttonColor: "bg-purple-600 hover:bg-purple-700",
  },
  {
    id: 3,
    title: "Agriculture",
    description: "Connect with farmers, suppliers, and agricultural resources to support farming and food security.",
    image: assets.service_img3,
    href: "/categories/agriculture",
    buttonText: "Explore Agriculture",
    buttonColor: "bg-green-600 hover:bg-green-700",
  },
]

const CategoryShowcase = () => {
  return (
    <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 space-y-20">
      {categories.map((category, index) => (
        <div
          key={category.id}
          className={`flex flex-col ${
            index % 2 === 0 ? "md:flex-row" : "md:flex-row-reverse"
          } items-center gap-8 md:gap-12`}
        >
          <div className="w-full md:w-1/2">
            <div className="relative aspect-[4/3] w-full overflow-hidden rounded-lg">
              <Image
                src={category.image}
                alt={category.title}
                fill
                className="object-cover"
              />
            </div>
          </div>
          <div className="w-full md:w-1/2 text-center md:text-left">
            <h2 className="text-2xl md:text-3xl font-bold text-gray-900 mb-4">
              {category.title}
            </h2>
            <p className="text-gray-600 mb-6 max-w-lg mx-auto md:mx-0">
              {category.description}
            </p>
            <Link
              href={category.href}
              className={`inline-block ${category.buttonColor} text-white font-medium px-6 py-3 rounded-md transition`}
            >
              {category.buttonText}
            </Link>
          </div>
        </div>
      ))}
    </section>
  )
}

export default CategoryShowcase
