'use client'

import { use } from 'react'
import Image from 'next/image'
import Link from 'next/link'
import { ArrowLeft } from 'lucide-react'
import { assets } from '@/assets/assets'

const slides = [
  {
    id: 1,
    tag: 'NEWS',
    tagText: 'Now entertaiment services at your finger tips',
    headline: "Nexa | Talent you'll love. Rates you'll trust.",
    price: '50,000',
    image: assets.hero_model_img3,
    bgColor: 'bg-green-200',
    description: 'Experience top-tier entertainment services delivered right to your doorstep. From live performances to event planning, we bring the spotlight to you.',
  },
  {
    id: 2,
    tag: 'NEW',
    tagText: 'Support the 2027 vision',
    headline: 'Leadership that delivers.',
    image: assets.gavanor_img,
    bgColor: 'bg-blue-200',
    description: 'Driven by a steadfast commitment to integrity and measurable results, our leadership focuses on actionable solutions for todays challenges. We are dedicated to creating job opportunities, elevating local infrastructure, and delivering on the promises that will move our region forward in 2027.',
    manifesto: 'Our manifesto is built on three pillars: Integrity in leadership, measurable results through actionable solutions, and dedication to job creation and infrastructure. We pledge to deliver on every promise made in 2027.',
  },
  {
    id: 3,
    tag: 'TRENDING',
    tagText: 'Live bands now available for booking',
    headline: 'Live music. Unforgettable moments.',
    price: '75,000',
    image: assets.Live_music_img,
    bgColor: 'bg-purple-200',
    description: 'Book live bands for your next event. From soulful acoustic sets to high-energy performances, we make your moments unforgettable.',
  },
]

const ItemPage = ({ params }) => {
  const resolvedParams = use(params)
  const item = slides.find(s => s.id === parseInt(resolvedParams.id))

  if (!item) {
    return (
      <div className='min-h-screen flex items-center justify-center'>
        <div className='text-center'>
          <h1 className='text-4xl font-bold mb-4'>Item not found</h1>
          <Link href="/" className='text-blue-500 hover:underline'>
            ← Back to home
          </Link>
        </div>
      </div>
    )
  }

  return (
    <div className='min-h-screen bg-gray-50'>
      <div className='max-w-6xl mx-auto px-4 py-8'>
        <Link href="/" className='inline-flex items-center gap-2 text-slate-600 hover:text-slate-900 mb-6'>
          <ArrowLeft size={20} />
          Back
        </Link>

        <div className='bg-white rounded-3xl overflow-hidden shadow-lg'>
          <div className='relative h-[400px] sm:h-[500px] bg-gray-100'>
            <Image
              src={item.image}
              alt={item.headline}
              fill
              className='object-contain p-4'
            />
          </div>

          <div className='p-6 sm:p-10'>
            <span className={`inline-block px-4 py-1 rounded-full text-xs font-semibold ${item.tagBg || 'bg-slate-800'} text-white mb-4`}>
              {item.tag}
            </span>
            <h1 className='text-3xl sm:text-5xl font-bold text-slate-900 mb-4'>
              {item.headline}
            </h1>
            {item.price && (
              <p className='text-2xl font-semibold text-slate-800 mb-4'>
                Kshs {item.price}
              </p>
            )}
            <p className='text-lg text-slate-600 leading-relaxed'>
              {item.description}
            </p>

            {item.manifesto && (
              <div className='mt-8 p-6 bg-slate-50 rounded-2xl'>
                <h3 className='text-xl font-bold text-slate-900 mb-3'>
                  Manifesto
                </h3>
                <p className='text-slate-700 leading-relaxed'>
                  {item.manifesto}
                </p>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}

export default ItemPage