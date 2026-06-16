'use client'
import { useEffect, useState } from "react"
import Loading from "@/components/Loading"
import toast from "react-hot-toast"
import { format } from "date-fns"
import { DeleteIcon, StarIcon } from "lucide-react"

const STATUS_COLORS = {
  1: "bg-red-100 text-red-700",
  2: "bg-orange-100 text-orange-700",
  3: "bg-amber-100 text-amber-700",
  4: "bg-green-100 text-green-700",
  5: "bg-emerald-100 text-emerald-700",
}

export default function AdminReviews() {
  const [reviews, setReviews] = useState([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState("")
  const [processingId, setProcessingId] = useState(null)

  const fetchReviews = async () => {
    setLoading(true)
    try {
      const res = await fetch("/api/reviews")
      const data = await res.json()
      setReviews(data.reviews || [])
    } catch {
      toast.error("Failed to load reviews")
    } finally {
      setLoading(false)
    }
  }

  const deleteReview = async (reviewId) => {
    setProcessingId(reviewId)
    try {
      const res = await fetch(`/api/reviews?reviewId=${reviewId}`, {
        method: "DELETE",
      })
      if (res.ok) {
        toast.success("Review deleted")
        setReviews(reviews.filter((r) => r.id !== reviewId))
      } else {
        toast.error("Failed to delete")
      }
    } catch {
      toast.error("Network error")
    } finally {
      setProcessingId(null)
    }
  }

  const getProductName = (review) => {
    if (!review.product) return review.productId
    return review.product.name
  }

  const getBuyerName = (review) => {
    if (!review.user) return review.userId
    return review.user.name || review.userId
  }

  useEffect(() => {
    fetchReviews()
  }, [])

  const filtered = reviews.filter((r) => {
    if (!search) return true
    const s = search.toLowerCase()
    return (
      getProductName(r).toLowerCase().includes(s) ||
      getBuyerName(r).toLowerCase().includes(s) ||
      r.body.toLowerCase().includes(s)
    )
  })

  if (loading) return <Loading />

  return (
    <div className="p-4 sm:p-6 max-w-7xl mx-auto">
      <h1 className="text-xl sm:text-2xl font-semibold text-slate-800 mb-6">Review Moderation</h1>

      <input
        type="text"
        placeholder="Search reviews, products, or buyers..."
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        className="mb-4 w-full max-w-md border border-slate-200 rounded-lg px-4 py-2 text-sm outline-none focus:border-slate-300"
      />

      {filtered.length === 0 ? (
        <div className="bg-white rounded-lg p-6 text-center border border-dashed">
          <p className="text-gray-500">No reviews found.</p>
        </div>
      ) : (
        <div className="overflow-x-auto bg-white rounded-lg shadow border border-gray-200">
          <table className="w-full text-sm text-left text-gray-600">
            <thead className="bg-gray-50 text-gray-700 text-xs uppercase tracking-wider border-b">
              <tr>
                <th className="px-3 sm:px-4 py-3">Buyer</th>
                <th className="px-3 sm:px-4 py-3 hidden md:table-cell">Product</th>
                <th className="px-3 sm:px-4 py-3">Rating</th>
                <th className="px-3 sm:px-4 py-3 hidden lg:table-cell">Review</th>
                <th className="px-3 sm:px-4 py-3 hidden sm:table-cell">Verified</th>
                <th className="px-3 sm:px-4 py-3 hidden md:table-cell">Date</th>
                <th className="px-3 sm:px-4 py-3">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {filtered.map((r) => (
                <tr key={r.id} className="hover:bg-slate-50/80">
                  <td className="px-3 sm:px-4 py-3 font-medium text-slate-800 text-xs sm:text-sm">
                    {getBuyerName(r)}
                  </td>
                  <td className="px-3 sm:px-4 py-3 text-xs sm:text-sm hidden md:table-cell">{getProductName(r)}</td>
                  <td className="px-3 sm:px-4 py-3">
                    <span className={`px-2 py-1 rounded-full text-xs font-bold ${STATUS_COLORS[r.rating] || "bg-gray-100"}`}>
                      {r.rating} ★
                    </span>
                  </td>
                  <td className="px-3 sm:px-4 py-3 text-xs max-w-[200px] truncate hidden lg:table-cell">{r.body}</td>
                  <td className="px-3 sm:px-4 py-3 hidden sm:table-cell">
                    {r.verified ? (
                      <span className="text-green-600 text-xs">✔ Verified</span>
                    ) : (
                      <span className="text-gray-400 text-xs">—</span>
                    )}
                  </td>
                  <td className="px-3 sm:px-4 py-3 text-xs whitespace-nowrap hidden md:table-cell">
                    {r.createdAt ? format(new Date(r.createdAt), "dd MMM yyyy") : "—"}
                  </td>
                  <td className="px-3 sm:px-4 py-3">
                    <button
                      onClick={() => deleteReview(r.id)}
                      disabled={processingId === r.id}
                      className="p-1.5 rounded hover:bg-red-50 text-red-500 disabled:opacity-50"
                    >
                      <DeleteIcon size={14} />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
