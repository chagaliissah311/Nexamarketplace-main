'use client'
import { useEffect, useState } from "react"
import ProductCard from "@/components/ProductCard"
import toast from "react-hot-toast"
import Loading from "@/components/Loading"
import { Heart, Compass, Sparkles } from "lucide-react"
import EmptyState from '@/components/EmptyState'
import Link from 'next/link'

export default function Favorites() {
  const [favorites, setFavorites] = useState([])
  const [loading, setLoading] = useState(true)

  const fetchFavorites = async () => {
    setLoading(true)
    try {
      const res = await fetch("/api/favorites")
      const data = await res.json()
      setFavorites(data.favorites || [])
    } catch {
      toast.error("Failed to load favorites")
    } finally {
      setLoading(false)
    }
  }

  const toggleFavorite = async (productId) => {
    try {
      const res = await fetch("/api/favorites", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ productId }),
      })
      const data = await res.json()
      if (data.favorited === false) {
        setFavorites(favorites.filter((f) => f.productId !== productId))
        toast.success("Removed from favorites")
      } else {
        toast.success("Added to favorites")
        setFavorites([{ productId, product: await fetch(`/api/products?id=${productId}`).then(r => r.json()).then(d => d.products[0]) }, ...favorites])
      }
    } catch {
      toast.error("Failed to toggle favorite")
    }
  }

  useEffect(() => {
    fetchFavorites()
  }, [])

  if (loading) return <Loading />

  return (
    <div className="min-h-[70vh] mx-6">
      <div className="max-w-7xl mx-auto my-6">
        <h1 className="text-2xl text-slate-700 font-medium mb-6 flex items-center gap-2">
          <Heart size={22} className="text-red-500 fill-red-500" />
          My Wishlist
        </h1>
        {favorites.length === 0 ? (
          <EmptyState
            title="Your wishlist is empty"
            description="Save products you love so they’re easy to revisit later."
            icon={Heart}
            tone="muted"
            action={
              <Link href="/explore" className="inline-flex items-center rounded-full bg-violet-600 px-4 py-2 text-sm font-semibold text-white hover:bg-violet-500">
                <Compass className="mr-2 h-4 w-4" /> Browse listings
              </Link>
            }
          />
        ) : (
          <div className="grid grid-cols-2 sm:flex flex-wrap gap-6 xl:gap-12 mx-auto mb-32">
            {favorites.map((fav) => (
              <ProductCard key={fav.productId} product={fav.product} />
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
