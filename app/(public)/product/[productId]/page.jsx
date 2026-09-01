'use client'
import ProductDescription from "@/components/ProductDescription"
import ProductDetails from "@/components/ProductDetails"
import { useParams } from "next/navigation"
import { useCallback, useEffect, useState } from "react"
import Loading from "@/components/Loading"
import { useUser } from "@clerk/nextjs"
import { MessageSquare } from "lucide-react"
import { useRouter } from "next/navigation"
import clientLogger from '@/lib/clientLogger'
import toast from "react-hot-toast"

export default function Product() {
  const { productId } = useParams()
  const router = useRouter()
  const { user } = useUser()
  const currentUserId = user?.id
  const [product, setProduct] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")
  const [startingConversation, setStartingConversation] = useState(false)

  const fetchProduct = useCallback(async () => {
    setLoading(true)
    setError("")
    const trimmedId = typeof productId === "string" ? productId.trim() : ""

    if (!trimmedId) {
      setError("Product identifier is missing")
      setLoading(false)
      return
    }

    const url = `/api/product/retrieve?id=${encodeURIComponent(trimmedId)}`

    try {
      const res = await fetch(url, {
        headers: { Accept: "application/json" },
        cache: "no-store",
      })

      const text = await res.text()

      try {
        const data = JSON.parse(text)

        if (!res.ok) {
          setError(data?.error || `Request failed (${res.status})`)
          return
        }

        if (!data?.product) {
          setError("Product not found")
          return
        }

        setProduct(data.product)
      } catch (parseError) {
        clientLogger.error("Invalid JSON response", parseError, text.slice(0, 200))
        setError("Invalid server response")
      }
    } catch (err) {
      clientLogger.error("Product fetch error:", err)
      setError("Failed to load product details")
    } finally {
      setLoading(false)
    }
  }, [productId])

  useEffect(() => {
    if (productId) {
      fetchProduct()
    }
    scrollTo(0, 0)
  }, [productId, fetchProduct])

  const startConversation = async () => {
    if (!currentUserId) {
      router.push("/sign-in")
      return
    }

    const vendorId = product?.store?.userId
    if (!vendorId) {
      toast.error("Vendor information not available for this product")
      return
    }
    if (currentUserId === vendorId) return

    setStartingConversation(true)
    try {
      const res = await fetch("/api/messages", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          buyerId: currentUserId,
          vendorId,
          productId: product.id,
          subject: `Question about ${product.name || "this listing"}`,
          body: "Hi, I'm interested in this service.",
        }),
      })
      const data = await res.json()
      if (res.ok) {
        router.push("/messages")
      } else {
        toast.error(data?.error || "Failed to start conversation")
      }
    } catch (e) {
      clientLogger.error("Start conversation error:", e)
      toast.error("Network error")
    } finally {
      setStartingConversation(false)
    }
  }

  if (loading) return <Loading />

  if (error) {
    return (
      <div className="mx-6 mt-20">
        <div className="max-w-7xl mx-auto">
          <div className="rounded-lg border border-red-200 bg-red-50 p-6 text-center">
            <p className="text-red-700 font-medium">{error}</p>
            <button
              onClick={fetchProduct}
              className="mt-4 rounded-md bg-red-600 px-4 py-2 text-white hover:bg-red-700"
            >
              Retry
            </button>
          </div>
        </div>
      </div>
    )
  }

  if (!product) {
    return (
      <div className="mx-6 mt-20">
        <div className="max-w-7xl mx-auto">
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-6 text-center">
            <p className="text-slate-700 font-medium">Product not found</p>
            <p className="mt-2 text-sm text-slate-500">The product you are looking for does not exist or has been removed.</p>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="mx-6">
      <div className="max-w-7xl mx-auto">
        <div className="text-gray-600 text-sm mt-8 mb-5">
          Home / Products / {product?.category ? product.category.replace(/[_-]+/g, ' ').replace(/\b\w/g, (char) => char.toUpperCase()) : 'Marketplace'}
        </div>

        {currentUserId && currentUserId !== product?.store?.userId && (
          <div className="mb-6">
            <button
              onClick={startConversation}
              disabled={startingConversation}
              className="inline-flex items-center gap-2 px-5 py-2.5 bg-slate-800 text-white rounded-lg text-sm hover:bg-slate-900 disabled:opacity-50 active:scale-95 transition"
            >
              <MessageSquare size={16} />
              {startingConversation ? "Opening chat..." : "Message Vendor"}
            </button>
          </div>
        )}

        <ProductDetails product={product} />
        <ProductDescription product={product} />
      </div>
    </div>
  )
}
