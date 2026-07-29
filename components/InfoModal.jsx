'use client'
import { XIcon } from 'lucide-react'
import Image from 'next/image'
import { getLocalFallback } from '@/lib/imageOptimizer'

export default function InfoModal({ product, onClose }) {
  if (!product) return null

  const currency = process.env.NEXT_PUBLIC_CURRENCY_SYMBOL || 'kshs'

  return (
    <div className='fixed inset-0 z-50 bg-black/40 backdrop-blur-sm flex items-center justify-center p-4'>
      <div className='relative w-full max-w-3xl rounded-3xl bg-white shadow-2xl overflow-hidden'>
        <div className='relative h-72 sm:h-96 bg-slate-100'>
          <Image
            src={product.images?.[0] || '/placeholder.png'}
            alt={product.name || 'Homepage product info'}
            fill
            sizes="(max-width: 768px) 100vw, 60vw"
            className='absolute inset-0 h-full w-full object-cover object-center'
            onError={(e) => {
              e.currentTarget.src = getLocalFallback(e.currentTarget.src) || '/placeholder.png'
            }}
          />
        </div>
        <div className='p-6 sm:p-8'>
          <div className='flex items-start justify-between gap-4'>
            <div>
              <p className='text-sm uppercase font-semibold tracking-[0.2em] text-slate-500'>Informational preview</p>
              <h2 className='mt-3 text-2xl font-semibold text-slate-900'>{product.name || 'Untitled product'}</h2>
            </div>
            <button onClick={onClose} className='text-slate-400 hover:text-slate-700 transition'>
              <XIcon size={28} />
            </button>
          </div>
          <div className='mt-5 grid gap-4 sm:grid-cols-[1fr_auto]'>
            <div className='space-y-4 text-slate-700'>
              <p className='text-sm leading-7'>{product.description || 'This item is featured for information only.'}</p>
              <div className='grid gap-3 sm:grid-cols-2'>
                <div className='rounded-2xl bg-slate-50 p-4'>
                  <p className='text-xs uppercase tracking-[0.2em] text-slate-500'>Category</p>
                  <p className='mt-2 text-base font-medium text-slate-900'>{product.category || 'General'}</p>
                </div>
                <div className='rounded-2xl bg-slate-50 p-4'>
                  <p className='text-xs uppercase tracking-[0.2em] text-slate-500'>Type</p>
                  <p className='mt-2 text-base font-medium text-slate-900'>{product.type || 'Information'}</p>
                </div>
              </div>
            </div>
            <div className='rounded-3xl border border-slate-200 bg-slate-50 p-4 text-slate-800'>
              <p className='text-xs uppercase tracking-[0.2em] text-slate-500'>Non-sale item</p>
              <p className='mt-4 text-xl font-semibold'>{currency}{product.price || 0}</p>
              <p className='mt-2 text-sm text-slate-500'>Displayed for information only. Purchases are handled in Explore & Rentals.</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
