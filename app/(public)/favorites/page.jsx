'use client'
import { useEffect, useState } from "react"
import ProductCard from "@/components/ProductCard"
import toast from "react-hot-toast"
import Loading from "@/components/Loading"
import { Heart } from "lucide-react"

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
          <div className="bg-white border border-dashed border-slate-200 rounded-xl p-12 text-center">
            <Heart size={48} className="mx-auto text-slate-300 mb-4" />
            <p className="text-slate-500">No favorites yet. Browse listings and save what you love.</p>
          </div>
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
