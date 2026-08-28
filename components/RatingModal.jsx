'use client'

import { Star } from 'lucide-react'
import { useState } from 'react'
import { XIcon } from 'lucide-react'
import toast from 'react-hot-toast'

const RatingModal = ({ ratingModal, setRatingModal }) => {
  const [rating, setRating] = useState(0)
  const [review, setReview] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [submitError, setSubmitError] = useState('')

  if (!ratingModal?.productId) {
    return null
  }

  const handleSubmit = async () => {
    if (rating < 1 || rating > 5) {
      return { ok: false, error: 'Please select a rating' }
    }
    if (review.trim().length < 5) {
      return { ok: false, error: 'Write a short review' }
    }

    let res
    try {
      res = await fetch('/api/rating', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          orderId: ratingModal.orderId,
          productId: ratingModal.productId,
          rating,
          review: review.trim(),
        }),
      })
    } catch {
      return { ok: false, error: 'Network error. Please check your connection and try again.' }
    }

    const data = await res.json().catch(() => ({}))
    if (!res.ok) {
      return { ok: false, error: data.error || 'Failed to submit rating' }
    }

    setRatingModal(null)
    setRating(0)
    setReview('')
    window.dispatchEvent(new CustomEvent('ratingSubmitted'))
    return { ok: true, data }
  }

  const submitRating = async (event) => {
    event.preventDefault()
    if (submitting) return
    setSubmitError('')
    setSubmitting(true)
    try {
      const result = await handleSubmit()
      if (!result.ok) {
        setSubmitError(result.error)
        toast.error(result.error)
      } else {
        toast.success('Rating submitted successfully')
      }
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className='fixed inset-0 z-120 flex items-center justify-center bg-black/10'>
      <div className='bg-white p-8 rounded-lg shadow-lg w-96 relative'>
        <button onClick={() => setRatingModal(null)} className='absolute top-3 right-3 text-gray-500 hover:text-gray-700'>
          <XIcon size={20} />
        </button>
        <h2 className='text-xl font-medium text-slate-600 mb-4'>Rate Product</h2>
        <form onSubmit={submitRating}>
        <div className='flex items-center justify-center mb-4' role='group' aria-label='Product rating'>
          {Array.from({ length: 5 }, (_, i) => (
            <Star
              key={i}
              className={`size-8 cursor-pointer ${rating > i ? 'text-green-400 fill-current' : 'text-gray-300'}`}
              onClick={() => setRating(i + 1)}
            />
          ))}
        </div>
        <textarea
          className='w-full p-2 border border-gray-300 rounded-md mb-4 focus:outline-none focus:ring-2 focus:ring-green-400'
          placeholder='Write your review (optional)'
          rows='4'
          value={review}
          onChange={(e) => setReview(e.target.value)}
        />
        <button
          type='submit'
          data-testid='submit-rating'
          disabled={submitting}
          className='w-full bg-green-500 text-white py-2 rounded-md hover:bg-green-600 disabled:opacity-50 disabled:cursor-not-allowed transition'
        >
          {submitting ? 'Submitting...' : 'Submit Rating'}
        </button>
        {submitError && <p role='alert' className='mt-3 text-sm text-red-600'>{submitError}</p>}
        </form>
      </div>
    </div>
  )
}

export default RatingModal
