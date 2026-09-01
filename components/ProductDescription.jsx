'use client'
import { ArrowRight, CalendarDaysIcon, DownloadIcon, SparklesIcon, StarIcon, TicketIcon } from "lucide-react"
import Image from "next/image"
import Link from "next/link"
import { useEffect, useState } from "react"
import { useUser } from "@clerk/nextjs"
import toast from "react-hot-toast"
import { sanitizeText } from "@/lib/sanitize"
import clientLogger from '@/lib/clientLogger'
import { getLocalFallback } from "@/lib/imageOptimizer"
import { StoreVerifiedBadge } from "@/components/VerifiedBadge"

const ProductDescription = ({ product }) => {

    const [selectedTab, setSelectedTab] = useState('description')
    const [selectedRating, setSelectedRating] = useState(0)
    const [reviewText, setReviewText] = useState('')
    const [submitting, setSubmitting] = useState(false)
  const [hasPurchased, setHasPurchased] = useState(false)
  const [checkingPurchase, setCheckingPurchase] = useState(false)
  const { user, isLoaded } = useUser()

    const handleReviewSubmit = async (e) => {
      e.preventDefault()

      if (!user) {
        return toast.error('Please login to write a review')
      }

      if (!hasPurchased) {
        return toast.error('You must purchase this service before reviewing')
      }

      if (selectedRating === 0) {
        return toast.error('Please select a star rating')
      }

      if (reviewText.trim().length < 5) {
        return toast.error('Review must be at least 5 characters')
      }

      setSubmitting(true)
      try {
        const sanitizedReview = sanitizeText(reviewText.trim());
        const res = await fetch('/api/rating', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                productId: product.id,
                rating: selectedRating,
                review: sanitizedReview,
            }),
        })

        const text = await res.text()
        let data = {}
        try {
          data = text ? JSON.parse(text) : {}
        } catch {
          data = {}
        }

        if (!res.ok) {
          return toast.error(data.error || 'Failed to submit review')
        }

        toast.success('Review submitted successfully')
        setSelectedRating(0)
        setReviewText('')
        window.location.reload()
      } catch (error) {
        toast.error('Something went wrong')
      } finally {
        setSubmitting(false)
      }
    }

    return (
        <div className="my-18 text-sm text-slate-600">

            {/* Tabs */}
            <div className="flex border-b border-slate-200 mb-6 max-w-2xl">
              {[
                { key: 'description', label: 'Description' },
                { key: 'reviews', label: `Reviews (${product.rating?.length || 0})` }
              ].map((tab) => (
                <button
                  key={tab.key}
                  onClick={() => setSelectedTab(tab.key)}
                  className={`${selectedTab === tab.key ? 'border-b-2 border-green-600 font-semibold text-slate-800' : 'text-slate-400 hover:text-slate-600'} px-3 py-2 font-medium transition-colors`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {/* Description */}
            {selectedTab === 'description' && (
              <div className="space-y-4">
                <p className="text-slate-600 leading-relaxed max-w-3xl">{product.description}</p>

                {(product.type === 'LIVE_STREAM_EVENT' || product.type === 'IN_PERSON_SESSION' || product.type === 'DIGITAL_DOWNLOAD' || product.type === 'SUBSCRIPTION') && (
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                    <div className="flex flex-wrap items-center gap-2">
                      {product.type === 'SUBSCRIPTION' ? <SparklesIcon className="text-amber-600" size={16} /> : product.type === 'DIGITAL_DOWNLOAD' ? <DownloadIcon className="text-blue-600" size={16} /> : <TicketIcon className="text-violet-600" size={16} />}
                      <p className="text-sm font-semibold text-slate-800">
                        {product.type === 'SUBSCRIPTION' ? 'Subscription access' : product.type === 'DIGITAL_DOWNLOAD' ? 'Digital access included' : 'Event access and ticketing'}
                      </p>
                    </div>
                    <div className="mt-3 grid gap-3 md:grid-cols-2">
                      {product.eventDate ? (
                        <div className="rounded-lg border border-slate-200 bg-white p-3">
                          <div className="flex items-center gap-2 text-sm text-slate-600">
                            <CalendarDaysIcon size={14} />
                            <span>Starts {new Date(product.eventDate).toLocaleString()}</span>
                          </div>
                        </div>
                      ) : null}
                      {product.maxCapacity ? (
                        <div className="rounded-lg border border-slate-200 bg-white p-3 text-sm text-slate-600">
                          Capacity: {product.maxCapacity} seats
                        </div>
                      ) : null}
                      {product.downloadUrl ? (
                        <div className="rounded-lg border border-slate-200 bg-white p-3 text-sm text-slate-600">
                          Includes a downloadable asset after purchase
                        </div>
                      ) : null}
                      <div className="rounded-lg border border-slate-200 bg-white p-3 text-sm text-slate-600">
                        {product.type === 'SUBSCRIPTION' ? 'Recurring plan access with renewal handling' : 'QR ticketing, waitlist support, and refund policy built in'}
                      </div>
                    </div>
                  </div>
                )}

                <div className="flex flex-wrap gap-2 pt-2">
                  <span className="px-3 py-1 rounded-full bg-green-50 text-green-700 text-xs font-medium border border-green-100">
                    {product.category ? product.category.replace(/[_-]+/g, ' ').replace(/\b\w/g, (char) => char.toUpperCase()) : 'Marketplace'}
                  </span>
                  {product.subCategory ? (
                    <span className="px-3 py-1 rounded-full bg-indigo-50 text-indigo-700 text-xs font-medium border border-indigo-100">
                      {product.subCategory}
                    </span>
                  ) : null}
                </div>
              </div>
            )}

            {/* Reviews Tab */}
            {selectedTab === 'reviews' && (
              <div className="space-y-6">
                {/* Existing Reviews */}
                <div className="space-y-5">
                  {product.rating && product.rating.length > 0 ? (
                    product.rating.map((item, index) => (
                      <div key={item.id || index} className="flex gap-4 bg-white rounded-xl p-5 shadow-sm border border-slate-100">
                         {item.user?.image ? (
                          <Image src={item.user.image} alt="" width={100} height={100} className="size-10 rounded-full shrink-0" onError={(e) => { e.currentTarget.src = getLocalFallback(e.currentTarget.src) || '/placeholder.png' }} />
                        ) : (
                          <div className="size-10 rounded-full bg-slate-200 flex items-center justify-center text-xs font-bold text-slate-500 shrink-0">
                            {item.user?.name?.charAt(0) || 'U'}
                          </div>
                        )}
                        <div className="flex-1 min-w-0">
                          <div className="flex flex-wrap items-center gap-2 mb-1">
                            <p className="font-medium text-slate-800 truncate">{item.user?.name || 'Anonymous'}</p>
                            <span className="text-xs text-slate-400">{item.createdAt ? new Date(item.createdAt).toLocaleDateString('en-GB') : ''}</span>
                          </div>
                          <div className="flex items-center">
                            {Array(5).fill('').map((_, idx) => (
                              <StarIcon key={idx} className='w-3 h-3 sm:w-3.5 sm:h-3.5 md:w-4 md:h-4 text-transparent mt-0.5' fill={item.rating >= idx + 1 ? '#00C950' : '#D1D5DB'} />
                            ))}
                            <span className="mx-2 text-xs text-slate-500">({item.rating})</span>
                          </div>
                          {item.review ? <p className="text-slate-600 mt-2 leading-relaxed">{item.review}</p> : null}
                        </div>
                      </div>
                    ))
                  ) : (
                    <div className="py-10 text-center text-slate-500">
                      <p className="text-lg font-medium text-slate-700">No reviews yet</p>
                      <p className="text-sm mt-1">Reviews from buyers will appear here.</p>
                    </div>
                  )}
                </div>

                {/* Write Review */}
                {!isLoaded ? (
                  <div className="mt-10 text-slate-500 text-sm">Checking purchase status...</div>
                ) : !user ? (
                  <div className="mt-10 bg-slate-50 border border-slate-200 rounded-lg p-5 text-center">
                    <p className="text-slate-700 font-medium">Please sign in to write a review</p>
                    <p className="text-xs text-slate-500 mt-1">You must be logged in to review a service.</p>
                  </div>
                ) : checkingPurchase ? (
                  <div className="mt-10 text-slate-500 text-sm">Checking purchase status...</div>
                ) : !hasPurchased ? (
                  <div className="mt-10 bg-slate-50 border border-slate-200 rounded-lg p-5 text-center">
                    <p className="text-slate-700 font-medium">Only verified buyers can review</p>
                    <p className="text-xs text-slate-500 mt-1">Purchase this service to unlock the review form.</p>
                  </div>
                ) : (
                  <form onSubmit={handleReviewSubmit} className="mt-8 bg-white border border-slate-200 rounded-lg p-5 space-y-4">
                    <h3 className="text-base font-semibold text-slate-800">Write a Review</h3>

                    <div>
                      <label className="block text-sm text-slate-700 mb-1">Your Rating</label>
                      <div className="flex items-center gap-2">
                        {[1, 2, 3, 4, 5].map((star) => (
                          <button
                            key={star}
                            type="button"
                            onClick={() => setSelectedRating(star)}
                            className="p-0.5"
                          >
                            <StarIcon
                              className={`w-7 h-7 transition-colors ${selectedRating >= star ? 'text-green-500 fill-current' : 'text-gray-300'}`}
                            />
                          </button>
                        ))}
                        <span className="text-xs text-slate-500 ml-2">{selectedRating ? `${selectedRating} / 5` : ''}</span>
                      </div>
                    </div>

                    <div>
                      <label className="block text-sm text-slate-700 mb-1">Your Review</label>
                      <textarea
                        className="w-full p-3 border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-green-400 resize-none"
                        placeholder="Share your experience with this service..."
                        rows={4}
                        value={reviewText}
                        onChange={(e) => setReviewText(e.target.value)}
                        required
                      />
                      <p className="text-xs text-slate-400 mt-1">Minimum 5 characters</p>
                    </div>

                    <button
                      type="submit"
                      disabled={submitting}
                      className="w-full bg-green-500 hover:bg-green-600 disabled:opacity-50 disabled:cursor-not-allowed text-white font-medium py-2.5 rounded-md transition"
                    >
                      {submitting ? 'Submitting...' : 'Submit Review'}
                    </button>
                  </form>
                )}
              </div>
            )}

            {product.store && (
              <div className="flex gap-3 mt-8">
                {product.store.logo ? (
                  <Image src={product.store.logo} alt="" width={100} height={100} className="size-11 rounded-full ring ring-slate-400 object-cover" onError={(e) => { e.currentTarget.src = getLocalFallback(e.currentTarget.src) || '/logo-placeholder.svg' }} />
                ) : (
                  <div className="size-11 rounded-full bg-slate-200 flex items-center justify-center text-xs font-bold text-slate-500 ring ring-slate-400">
                    {product.store.name?.charAt(0) || 'S'}
                  </div>
                )}
                <div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <p className="font-medium text-slate-600">Product by {product.store.name}</p>
                    <StoreVerifiedBadge verification={product.store.user?.verificationProfile} compact />
                  </div>
                  <Link href={`/explore?username=${product.store.username}`} className="flex items-center gap-1.5 text-green-500">
                    View store <ArrowRight size={14} />
                  </Link>
                </div>
              </div>
            )}
        </div>
    )
}

export default ProductDescription
