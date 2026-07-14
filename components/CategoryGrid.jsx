'use client'
import Image from "next/image"
import Link from "next/link"
import { ArrowRightIcon } from "lucide-react"
import { assets } from "@/assets/assets"

const categories = [
  {
    id: 1,
    title: "Business & Stores",
    description: "Empowering local commerce with tools for entrepreneurs and marketplace listings.",
    image: assets.service_img5,
    href: "/categories/business",
    buttonText: "Discover Business",
    buttonColor: "bg-black hover:bg-gray-800",
  },
  {
    id: 2,
    title: "Creators & Talent",
    description: "Celebrating African creativity and providing a platform for artists to thrive.",
    image: assets.service_img6,
    href: "/categories/creators",
    buttonText: "Join Creators",
    buttonColor: "bg-purple-600 hover:bg-purple-700",
  },
  {
    id: 3,
    title: "Agriculture",
    description: "Supporting sustainable farming and connecting communities with agricultural resources.",
    image: assets.service_img7,
    href: "/categories/agriculture",
    buttonText: "Explore Agriculture",
    buttonColor: "bg-green-600 hover:bg-green-700",
  },
  {
    id: 4,
    title: "Education & Schools",
    description: "Access educational resources, connect with schools, and unlock learning opportunities.",
    image: assets.service_img8,
    href: "/categories/education",
    buttonText: "Learn More",
    buttonColor: "bg-blue-600 hover:bg-blue-700",
  },
]

const CategoryGrid = () => {
  return (
    <section className="relative py-20">
      <div className="absolute inset-0">
        <Image
          src={assets.service_img5}
          alt="Background"
          fill
          className="object-cover"
        />
        <div className="absolute inset-0 bg-black/60" />
      </div>
      <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="text-center mb-12">
          <h2 className="text-3xl md:text-4xl font-bold text-white mb-4">
            NEXA AFRICA
          </h2>
          <p className="text-gray-300 max-w-2xl mx-auto">
            Creating Opportunities
          </p>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {categories.map((category) => (
            <div
              key={category.id}
              className="relative aspect-[16/9] w-full overflow-hidden rounded-lg group"
            >
              <Image
                src={category.image}
                alt={category.title}
                fill
                className="object-cover group-hover:scale-105 transition-transform duration-500"
              />
              <div className="absolute inset-0 bg-black/40 group-hover:bg-black/50 transition-colors" />
              <div className="absolute inset-0 flex flex-col items-center justify-center text-center p-6">
                <h3 className="text-xl md:text-2xl font-bold text-white mb-2">
                  {category.title}
                </h3>
                <p className="text-gray-200 text-sm mb-4 max-w-md">
                  {category.description}
                </p>
                <Link
                  href={category.href}
                  className={`${category.buttonColor} text-white font-medium px-6 py-2 rounded-md transition text-sm`}
                >
                  {category.buttonText}
                </Link>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}

export default CategoryGrid
