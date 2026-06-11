import Image from 'next/image'
import Link from 'next/link'
import { ArrowLeft } from 'lucide-react'
import  prisma  from '@/lib/prisma'

// Server Component — fetches from Prisma dynamically
export async function generateMetadata({ params }) {
  const resolvedParams = await params
  
  const product = await prisma.product.findUnique({
    where: { id: resolvedParams.id },
  })
  
  if (!product) {
    return { title: 'Product Not Found' }
  }

  return {
    title: product.name,
    description: product.description,
  }
}

const ProductPage = async ({ params }) => {
  const resolvedParams = await params

  // FIX: Removed invalid 'category' and 'vendor' from include.
  // Added 'store' to cleanly fetch supplier/vendor information.
  const product = await prisma.product.findUnique({
    where: { id: resolvedParams.id },
    include: {
      store: true,
    },
  })

  if (!product) {
    return (
      <div className='min-h-screen flex items-center justify-center'>
        <div className='text-center'>
          <h1 className='text-4xl font-bold mb-4'>Product not found</h1>
          <Link href="/" className='text-blue-500 hover:underline'>
            ← Back to home
          </Link>
        </div>
      </div>
    )
  }

  // FIX: Extracted the first item from the images array as a fallback for imageUrl
  const displayImage = product.images?.[0] || '/placeholder.png'

  // FIX: Dynamic badges mapped to your true model configuration
  const availabilityText = product.isAvailable ? 'IN STOCK' : 'OUT OF STOCK'
  const badgeStyle = product.isAvailable ? 'bg-green-600' : 'bg-red-600'

  return (
    <div className='min-h-screen bg-gray-50'>
      <div className='max-w-6xl mx-auto px-4 py-8'>
        <Link 
          href="/" 
          className='inline-flex items-center gap-2 text-slate-600 hover:text-slate-900 mb-6'
        >
          <ArrowLeft size={20} />
          Back
        </Link>

        <div className='bg-white rounded-3xl overflow-hidden shadow-lg'>
          <div className='relative h-[400px] sm:h-[500px] bg-gray-100'>
            <Image
              src={displayImage}
              alt={product.name}
              fill
              priority
              sizes="(max-width: 640px) 100vw, 600px"
              className='object-contain p-4'
            />
          </div>

          <div className='p-6 sm:p-10'>
            {/* FIX: Replaced fake tagBg/status fields with conditional state based on isAvailable */}
            <span className={`inline-block px-4 py-1 rounded-full text-xs font-semibold ${badgeStyle} text-white mb-4`}>
              {availabilityText}
            </span>
            
            {/* Additional info badge to show category context since it's a scalar enum */}
            <span className='inline-block ml-2 px-4 py-1 rounded-full text-xs font-semibold bg-slate-100 text-slate-800 mb-4 uppercase'>
              {product.category.replace(/_/g, ' ')}
            </span>

            <h1 className='text-3xl sm:text-5xl font-bold text-slate-900 mb-4'>
              {product.name}
            </h1>
            
            {product.price && (
              <p className='text-2xl font-semibold text-slate-800 mb-4'>
                Kshs {product.price}
              </p>
            )}
            
            <p className='text-lg text-slate-600 leading-relaxed mb-6'>
              {product.description}
            </p>

            {/* Vendor Display: Safely reading from your active Store relation */}
            {product.store && (
              <div className='p-4 bg-slate-50 border border-slate-100 rounded-2xl mb-6'>
                <p className='text-xs font-bold uppercase tracking-wider text-slate-400 mb-1'>Sold By</p>
                <p className='text-base font-semibold text-slate-800'>{product.store.name}</p>
                <p className='text-sm text-slate-500'>{product.store.description}</p>
              </div>
            )}

            {/* NOTE: product.manifesto block removed completely as it is not part of your Prisma schema */}
          </div>
        </div>
      </div>
    </div>
  )
}

export default ProductPage
