'use client'
import { ArrowRight, StarIcon } from "lucide-react"
import Image from "next/image"
import Link from "next/link"
import { useState } from "react"
import { useUser } from "@clerk/nextjs"
import toast from "react-hot-toast"

const ProductDescription = ({ product }) => {

    const [selectedTab, setSelectedTab] = useState('Description')
    const [selectedRating, setSelectedRating] = useState(0)
    const [reviewText, setReviewText] = useState('')
    const [submitting, setSubmitting] = useState(false)
    const { user } = useUser()

    const handleReviewSubmit = async (e) => {
        e.preventDefault()

        if (!user) {
            return toast.error('Please login to write a review')
        }

        if (selectedRating === 0) {
            return toast.error('Please select a star rating')
        }

        if (reviewText.trim().length < 5) {
            return toast.error('Review must be at least 5 characters')
        }

        setSubmitting(true)
        try {
            const res = await fetch('/api/rating', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    productId: product.id,
                    rating: selectedRating,
                    review: reviewText.trim(),
                }),
            })

            const data = await res.json()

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
                {['Description', 'Reviews'].map((tab, index) => (
                    <button className={`${tab === selectedTab ? 'border-b-[1.5px] font-semibold' : 'text-slate-400'} px-3 py-2 font-medium`} key={index} onClick={() => setSelectedTab(tab)}>
                        {tab}
                    </button>
                ))}
            </div>

            {/* Description */}
            {selectedTab === "Description" && (
                <p className="max-w-xl">{product.description}</p>
            )}

            {/* Reviews */}
            {selectedTab === "Reviews" && (
                <div>
                    <div className="flex flex-col gap-3 mt-14">
                        {product.rating?.map((item, index) => (
                            <div key={index} className="flex gap-5 mb-10">
                                <Image src={item.user?.image || "/placeholder.png"} alt="" className="size-10 rounded-full" width={100} height={100} />
                                <div>
                                    <div className="flex items-center" >
                                        {Array(5).fill('').map((_, index) => (
                                            <StarIcon key={index} className='w-3 h-3 sm:w-3.5 sm:h-3.5 md:w-4 md:h-4 text-transparent mt-0.5' fill={item.rating >= index + 1 ? "#00C950" : "#D1D5DB"} />
                                        ))}
                                    </div>
                                    <p className="text-sm max-w-lg my-4">{item.review}</p>
                                    <p className="font-medium text-slate-800">{item.user?.name || "Anonymous"}</p>
                                    <p className="mt-3 font-light">{new Date(item.createdAt).toDateString()}</p>
                                </div>
                            </div>
                        ))}
                        {(!product.rating || product.rating.length === 0) && (
                            <p className="text-slate-400 mt-4">No reviews yet. Be the first to review!</p>
                        )}
                    </div>

                    {/* Write Review Form */}
                    {user && (
                        <form onSubmit={handleReviewSubmit} className="mt-10 p-6 bg-slate-50 rounded-lg max-w-xl">
                            <h3 className="text-lg font-semibold text-slate-800 mb-4">Write a Review</h3>

                            <div className="flex items-center gap-2 mb-4">
                                <span className="text-sm text-slate-600">Your Rating:</span>
                                <div className="flex items-center">
                                    {[1, 2, 3, 4, 5].map((star) => (
                                        <button
                                            key={star}
                                            type="button"
                                            onClick={() => setSelectedRating(star)}
                                            className="p-0.5"
                                        >
                                            <StarIcon
                                                className={`w-6 h-6 ${selectedRating >= star ? "text-green-500 fill-current" : "text-gray-300"}`}
                                            />
                                        </button>
                                    ))}
                                </div>
                            </div>

                            <textarea
                                className="w-full p-3 border border-slate-200 rounded-md mb-4 focus:outline-none focus:ring-2 focus:ring-green-400 resize-none"
                                placeholder="Share your experience with this service..."
                                rows="4"
                                value={reviewText}
                                onChange={(e) => setReviewText(e.target.value)}
                                required
                            />

                            <button
                                type="submit"
                                disabled={submitting}
                                className="w-full bg-green-500 text-white py-2.5 rounded-md hover:bg-green-600 transition disabled:opacity-50 disabled:cursor-not-allowed"
                            >
                                {submitting ? 'Submitting...' : 'Submit Review'}
                            </button>
                        </form>
                    )}
                </div>
            )}

            {product.store && (
                <>
                    {/* Store Page */}
                    <div className="flex gap-3 mt-14">
                        <Image src={product.store.logo} alt="" className="size-11 rounded-full ring ring-slate-400" width={100} height={100} />
                        <div>
                            <p className="font-medium text-slate-600">Product by {product.store.name}</p>
                            <Link href={`/shop/${product.store.username}`} className="flex items-center gap-1.5 text-green-500"> view store <ArrowRight size={14} /></Link>
                        </div>
                    </div>
                </>
            )}
        </div>
    )
}

export default ProductDescription