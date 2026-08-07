'use client'

export const dynamic = 'force-dynamic'

import { useEffect, useState } from "react"
import { toast } from "react-hot-toast"
import Image from "next/image"
import Loading from "@/components/Loading"
import clientLogger from '@/lib/clientLogger'

export default function AdminManageRentals() {
  const currency = process.env.NEXT_PUBLIC_CURRENCY_SYMBOL || 'kshs'

  const [loading, setLoading] = useState(true)
  const [rentals, setRentals] = useState([])

  const fetchRentals = async () => {
    setLoading(true)
    try {
      const res = await fetch("/api/admin/products?category=KENYAN_RENTAL_HOUSES")
      if (!res.ok) {
        const errorText = await res.text()
        let errorMessage = "Failed to fetch rentals"
        try {
          const errorData = JSON.parse(errorText)
          errorMessage = errorData.error || errorMessage
        } catch {
          errorMessage = `${res.status} ${res.statusText}`
        }
        clientLogger.error("Rentals fetch error:", errorMessage)
        setRentals([])
      } else {
        const text = await res.text()
        try {
          const data = JSON.parse(text)
          setRentals(data.products || [])
        } catch {
          clientLogger.error("Invalid JSON response")
          setRentals([])
        }
      }
    } catch (error) {
      clientLogger.error("Rentals fetch error:", error)
      setRentals([])
    } finally {
      setLoading(false)
    }
  }

  const toggleAvailability = async (productId) => {
    const product = rentals.find(p => p.id === productId)
    if (!product) return

    try {
      const res = await fetch("/api/admin/products", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ productId, isAvailable: !product.isAvailable })
      })

      if (!res.ok) {
        const errorText = await res.text()
        let errorMessage = "Failed to update rental availability"
        try {
          const errorData = JSON.parse(errorText)
          errorMessage = errorData.error || errorMessage
        } catch {
          errorMessage = `${res.status} ${res.statusText}`
        }
        clientLogger.error("Toggle availability error:", errorMessage)
        toast.error(errorMessage)
        return
      }

      setRentals(rentals.map(p => 
        p.id === productId ? { ...p, isAvailable: !p.isAvailable } : p
      ))
    } catch (error) {
      clientLogger.error("Toggle availability error:", error)
      toast.error("Network error: Failed to update rental availability")
    }
  }

  const deleteRental = async (productId) => {
    if (!confirm("Are you sure you want to delete this rental listing? This will also remove it from search results.")) return

    toast.promise(
      fetch("/api/admin/products", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ productId })
      }).then(res => {
        if (res.ok) {
          setRentals(rentals.filter(r => r.id !== productId))
        } else {
          return Promise.reject(res.statusText)
        }
      }),
      { loading: "Deleting rental...", success: "Rental deleted", error: "Failed to delete rental" }
    )
  }

  useEffect(() => {
    fetchRentals()
  }, [])

  if (loading) return <Loading />

  return (
    <>
      <h1 className="text-2xl text-slate-500 mb-5">Manage <span className="text-slate-800 font-medium">Rental Listings</span></h1>
      <table className="w-full max-w-6xl text-left ring ring-slate-200 rounded overflow-hidden text-sm">
        <thead className="bg-slate-50 text-gray-700 uppercase tracking-wider">
          <tr>
            <th className="px-4 py-3">Image</th>
            <th className="px-4 py-3">Name</th>
            <th className="px-4 py-3 hidden md:table-cell">Location</th>
            <th className="px-4 py-3 hidden md:table-cell">Price (Ksh)</th>
            <th className="px-4 py-3">Available</th>
            <th className="px-4 py-3">Store</th>
            <th className="px-4 py-3">Actions</th>
          </tr>
        </thead>
        <tbody className="text-slate-700">
          {rentals.map((rental) => (
            <tr key={rental.id} className="border-t border-gray-200 hover:bg-gray-50">
              <td className="px-4 py-3">
                <Image width={40} height={40} className='p-1 shadow rounded cursor-pointer object-cover' 
                       src={rental.images?.[0] || "/placeholder.png"} alt={rental.name} />
              </td>
              <td className="px-4 py-3 font-medium">
                {rental.name}
              </td>
              <td className="px-4 py-3 hidden md:table-cell">
                {rental.location || rental.description?.slice(0, 50) || '—'}
              </td>
              <td className="px-4 py-3 hidden md:table-cell">
                Ksh {rental.price ? rental.price.toLocaleString() : '—'}
              </td>
              <td className="px-4 py-3">
                <label className="relative inline-flex items-center cursor-pointer text-gray-900 gap-3">
                  <input type="checkbox" className="sr-only peer" 
                         onChange={() => toast.promise(toggleAvailability(rental.id), { loading: "Updating..." })} 
                         checked={rental.isAvailable !== false} />
                  <div className="w-9 h-5 bg-slate-300 rounded-full peer peer-checked:bg-green-600 transition-colors duration-200"></div>
                  <span className="dot absolute left-1 top-1 w-3 h-3 bg-white rounded-full transition-transform duration-200 ease-in-out peer-checked:translate-x-4"></span>
                </label>
              </td>
              <td className="px-4 py-3 hidden md:table-cell">
                {rental.store?.name || 'No Store'}
              </td>
              <td className="px-4 py-3">
                <button onClick={() => deleteRental(rental.id)} 
                        className="text-red-600 hover:bg-red-50 px-2 py-1 rounded text-xs">
                  Delete
                </button>
              </td>
            </tr>
          ))}
          {!loading && rentals.length === 0 && (
            <tr>
              <td colSpan="7" className="px-4 py-8 text-center text-slate-400 italic">
                No rental listings found
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </>
  )
}
