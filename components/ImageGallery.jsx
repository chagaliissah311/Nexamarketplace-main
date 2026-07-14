'use client'
import Image from "next/image"
import { assets } from "@/assets/assets"

const images = [
  { id: 1, src: assets.service_img4, alt: "Gallery image 1" },
  { id: 2, src: assets.service_img5, alt: "Gallery image 2" },
  { id: 3, src: assets.service_img6, alt: "Gallery image 3" },
]

const ImageGallery = () => {
  return (
    <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16">
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {images.map((image) => (
          <div
            key={image.id}
            className="relative aspect-square w-full overflow-hidden rounded-lg"
          >
            <Image
              src={image.src}
              alt={image.alt}
              fill
              className="object-cover hover:scale-105 transition-transform duration-500"
            />
          </div>
        ))}
      </div>
    </section>
  )
}

export default ImageGallery
