import Image from 'next/image'
import Link from 'next/link'
import { ArrowLeft } from 'lucide-react'
import { findCatalogProductById } from '@/modules/catalog'
import { assets } from '@/assets/assets'
import { createShareMetadata } from '@/lib/shareMetadata'

// ISR: revalidate this product page every 60 seconds
export const revalidate = 60

const staticBanners = {
  "1": {
    name: "Nexa | Talent you'll love. Rates you'll trust.",
    description: "Welcome to Nexa's flagship entertainment network. We connect creative young visionaries, directors, dancers, and theater groups with audiences who value authentic performance and professional services. Our mission is to streamline booking, manage transparent staging rates, and bring high-quality entertainment directly to your events.",
    category: "CAMPAIGN_NEWS",
    isAvailable: true,
    displayImage: assets?.hero_model_img3 || "/placeholder.png",
    // 📸 LINK YOUR REAL ASSETS OBJECTS HERE:
    supportingImages: [
      assets?.theatre_img, 
      assets?.service_img1,
      assets?.service_img2,
      assets?.vocal_img1,
      assets?.vocal_img2
    ]
  },
  "2": {
    name: "Djs that move the crowd| Experience unforgettable",
    description: "Empowering communities through sound innovation and creative direction. The 2027 vision focuses on building secure digital platforms for DJs and local performers, nurturing youth leadership in music culture, and establishing centralized hubs for mastering both live performance and digital artistry.",
    category: "VISION_2027",
    isAvailable: true,
    displayImage: assets?.Dj_Sutai_img || "/placeholder.png",
    supportingImages: [
      assets?.service_img3,
      assets?.service_img4,
      assets?.vocal_img3,
      assets?.vocal_img1,

    ]
  },
  "3": {
    name: "Live Music & Entertainment Bands",
    description: "Unforgettable musical moments tailored exactly to your gatherings. From cultural acoustic ensembles to modern live session bands, explore our master rosters available for weddings, corporate galas, and theatrical setups. Fully optimized sound infrastructure management available on booking.",
    category: "LIVE_BANDS",
    price: "75,000",
    isAvailable: true,
    displayImage: assets?.vocal_img3 || "/placeholder.png",
    supportingImages: [
      assets?.service_img5,
      assets?.service_img6,
      assets?.service_img7,
      assets?.service_img8
    ]
  }
}

export async function generateMetadata({ params }) {
  const resolvedParams = await params
  const idStr = String(resolvedParams.id)

  if (staticBanners[idStr]) {
    return createShareMetadata({
      title: staticBanners[idStr].name,
      description: staticBanners[idStr].description,
      path: `/items/${encodeURIComponent(idStr)}`,
      image: staticBanners[idStr].displayImage,
    })
  }
  
  const product = await findCatalogProductById(resolvedParams.id)
  
  if (!product) {
    return createShareMetadata({
      title: 'Product Not Found | NexaAfriqa',
      description: 'This product listing is unavailable.',
      path: `/items/${encodeURIComponent(idStr)}`,
    })
  }

  return createShareMetadata({
    title: product.name,
    description: product.description || `Explore ${product.name} from a trusted NexaAfriqa seller.`,
    path: `/items/${encodeURIComponent(idStr)}`,
    image: Array.isArray(product.images) ? product.images[0] : undefined,
  })
}

const ProductPage = async ({ params }) => {
  const resolvedParams = await params
  const idStr = String(resolvedParams.id)

  let product = null
  let isStaticBanner = false

  if (staticBanners[idStr]) {
    product = staticBanners[idStr]
    isStaticBanner = true
  } else {
    product = await findCatalogProductById(resolvedParams.id, { include: { store: true } })
  }

  if (!product) {
    return (
      <div className='min-h-screen flex items-center justify-center bg-gray-50'>
        <div className='text-center'>
          <h1 className='text-4xl font-bold mb-4 text-slate-800'>Product not found</h1>
          <Link href="/" className='text-blue-500 hover:underline font-medium'>
            ← Back to home
          </Link>
        </div>
      </div>
    )
  }

  const displayImage = isStaticBanner ? product.displayImage : (product.images?.[0] || '/placeholder.png')
  const availabilityText = isStaticBanner ? 'FEATURED INFO' : (product.isAvailable ? 'IN STOCK' : 'OUT OF STOCK')
  const badgeStyle = isStaticBanner ? 'bg-indigo-600' : (product.isAvailable ? 'bg-green-600' : 'bg-red-600')

  return (
    <div className='min-h-screen bg-gray-50 text-slate-900 antialiased'>
      <div className='max-w-6xl mx-auto px-4 py-8'>
        
        <Link 
          href="/" 
          className='inline-flex items-center gap-2 text-slate-600 hover:text-slate-900 transition mb-6 font-medium'
        >
          <ArrowLeft size={20} />
          Back to Home
        </Link>

        {/* Layout Grid Layout Shell */}
        <div className='bg-white rounded-3xl overflow-hidden shadow-xl border border-slate-100 grid grid-cols-1 md:grid-cols-2 gap-4'>
          
          {/* Main Hero Card Banner Left Image */}
          <div className='relative h-[350px] sm:h-[450px] md:h-full min-h-[400px] bg-slate-50 flex items-center justify-center p-6'>
            <Image
              src={displayImage}
              alt={product.name}
              fill
              priority
              sizes="(max-width: 768px) 100vw, 50vw"
              className='object-contain p-4'
            />
          </div>

          {/* Right Information Panel Text Container */}
          <div className='p-8 sm:p-12 flex flex-col justify-center'>
            
            <div className="flex flex-wrap gap-2 mb-6">
              <span className={`inline-block px-4 py-1 rounded-full text-xs font-bold tracking-wider ${badgeStyle} text-white uppercase`}>
                {availabilityText}
              </span>
              
              <span className='inline-block px-4 py-1 rounded-full text-xs font-bold tracking-wider bg-slate-100 text-slate-700 uppercase'>
                {product.category.replace(/_/g, ' ')}
              </span>
            </div>

            <h1 className='text-3xl sm:text-4xl font-extrabold text-slate-900 tracking-tight mb-4 leading-tight'>
              {product.name}
            </h1>
            
            {product.price && (
              <p className='text-2xl font-black text-slate-800 mb-6'>
                Kshs {product.price}
              </p>
            )}
            
            <hr className="border-slate-100 mb-6" />

            <p className='text-base sm:text-lg text-slate-600 leading-relaxed whitespace-pre-line mb-8 font-normal'>
              {product.description}
            </p>

            {/* 📸 Supporting Images Layout Section */}
            {isStaticBanner && product.supportingImages && product.supportingImages.length > 0 && (
              <div className="mt-4 mb-6">
                <h3 className="text-sm font-bold uppercase tracking-wider text-slate-400 mb-3">
                  Gallery & Event Highlights
                </h3>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                  {product.supportingImages.map((imgAsset, index) => {
                    // Safe guard block to make sure the imported object is loaded
                    if (!imgAsset) return null;

                    return (
                      <div 
                        key={index} 
                        className="relative h-24 sm:h-28 bg-slate-100 rounded-xl overflow-hidden border border-slate-200 group shadow-sm"
                      >
                        <Image
                          src={imgAsset}
                          alt={`Supporting showcase ${index + 1}`}
                          fill
                          sizes="(max-width: 640px) 50vw, 33vw"
                          className="object-cover transition-transform duration-200 group-hover:scale-105"
                        />
                      </div>
                    )
                  })}
                </div>
              </div>
            )}

            {!isStaticBanner && product.store && (
              <div className='p-5 bg-slate-50 border border-slate-100 rounded-2xl'>
                <p className='text-xs font-bold uppercase tracking-widest text-slate-400 mb-1'>Provider Identity</p>
                <p className='text-base font-bold text-slate-800'>{product.store.name}</p>
                <p className='text-sm text-slate-500 mt-1'>{product.store.description}</p>
              </div>
            )}

          </div>
        </div>

      </div>
    </div>
  )
}

export default ProductPage
