'use client'
import { useEffect, useState } from "react"
import { toast } from "react-hot-toast"
import Image from "next/image"
import Loading from "@/components/Loading"
import clientLogger from '@/lib/clientLogger'

export default function AdminManageProducts() {
  const currency = process.env.NEXT_PUBLIC_CURRENCY_SYMBOL || 'kshs'

  const [loading, setLoading] = useState(true)
  const [products, setProducts] = useState([])

  const fetchProducts = async () => {
    setLoading(true)
    try {
      const res = await fetch("/api/admin/products")
      if (!res.ok) {
        // Handle HTTP errors (like 401 Unauthorized)
        const errorText = await res.text()
        let errorMessage = "Failed to fetch products"
        try {
          const errorData = JSON.parse(errorText)
          errorMessage = errorData.error || errorMessage
        } catch {
          // If error response is not JSON, use the text or status
          errorMessage = `${res.status} ${res.statusText}`
        }
        clientLogger.error("Products fetch error:", errorMessage)
        setProducts([])
      } else {
        const text = await res.text()
        try {
          const data = JSON.parse(text)
          setProducts(data.products || [])
        } catch {
          clientLogger.error("Invalid JSON response")
          setProducts([])
        }
      }
    } catch (error) {
      clientLogger.error("Products fetch error:", error)
      setProducts([])
    } finally {
      setLoading(false)
    }
  }

  const toggleAvailability = async (productId) => {
    const product = products.find(p => p.id === productId)
    if (!product) return

    try {
      const res = await fetch("/api/admin/products", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ productId, isAvailable: !product.isAvailable })
      })

      if (!res.ok) {
        // Handle HTTP errors
        const errorText = await res.text()
        let errorMessage = "Failed to update product availability"
        try {
          const errorData = JSON.parse(errorText)
          errorMessage = errorData.error || errorMessage
        } catch {
          // If error response is not JSON, use the text or status
          errorMessage = `${res.status} ${res.statusText}`
        }
        clientLogger.error("Toggle availability error:", errorMessage)
        toast.error(errorMessage)
        return
      }

      setProducts(products.map(p => 
        p.id === productId ? { ...p, isAvailable: !p.isAvailable } : p
      ))
    } catch (error) {
      clientLogger.error("Toggle availability error:", error)
      toast.error("Network error: Failed to update product availability")
    }
  }

  const deleteProduct = async (productId) => {
    if (!confirm("Archive this product? It will be hidden from buyers, and existing order history will be preserved.")) return

    try {
      const response = await fetch("/api/admin/products", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ productId })
      })
      const result = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(result.error || "Failed to archive product")
      setProducts(current => current.map(product => product.id === productId ? { ...product, archivedAt: result.product.archivedAt } : product))
      toast.success("Product archived; order history preserved")
    } catch (error) {
      toast.error(error.message || "Failed to archive product")
    }
  }

  useEffect(() => {
    fetchProducts()
  }, [])

  if (loading) return <Loading />

  return (
    <>
      <h1 className="text-2xl text-slate-500 mb-5">Manage <span className="text-slate-800 font-medium">All Products</span></h1>
      <table className="w-full max-w-6xl text-left ring ring-slate-200 rounded overflow-hidden text-sm">
        <thead className="bg-slate-50 text-gray-700 uppercase tracking-wider">
          <tr>
            <th className="px-4 py-3">Name</th>
            <th className="px-4 py-3 hidden md:table-cell">Description</th>
            <th className="px-4 py-3 hidden md:table-cell">MRP</th>
            <th className="px-4 py-3">Price</th>
            <th className="px-4 py-3">Available</th>
            <th className="px-4 py-3">Store</th>
            <th className="px-4 py-3">Actions</th>
          </tr>
        </thead>
        <tbody className="text-slate-700">
          {products.map((product) => (
            <tr key={product.id} className="border-t border-gray-200 hover:bg-gray-50">
              <td className="px-4 py-3">
                <div className="flex gap-2 items-center">
                  <Image width={40} height={40} className='p-1 shadow rounded cursor-pointer' 
                         src={product.images?.[0] || "/placeholder.png"} alt={product.name} />
                  {product.name}
                </div>
              </td>
              <td className="px-4 py-3 max-w-md text-slate-600 hidden md:table-cell truncate">
                {product.description}
              </td>
              <td className="px-4 py-3 hidden md:table-cell">
                {currency} {(product.mrp || product.price).toLocaleString()}
              </td>
              <td className="px-4 py-3">
                {currency} {product.price.toLocaleString()}
              </td>
              <td className="px-4 py-3">
                <label className="relative inline-flex items-center cursor-pointer text-gray-900 gap-3">
                      <input type="checkbox" className="sr-only peer" disabled={Boolean(product.archivedAt)}
                         onChange={() => toast.promise(toggleAvailability(product.id), { loading: "Updating..." })} 
                         checked={product.isAvailable !== false} />
                  <div className="w-9 h-5 bg-slate-300 rounded-full peer peer-checked:bg-green-600 transition-colors duration-200"></div>
                  <span className="dot absolute left-1 top-1 w-3 h-3 bg-white rounded-full transition-transform duration-200 ease-in-out peer-checked:translate-x-4"></span>
                </label>
              </td>
               <td className="px-4 py-3">
                 {product.store?.name || 'No Store'}
               </td>
               <td className="px-4 py-3">
                 <button onClick={() => deleteProduct(product.id)} disabled={Boolean(product.archivedAt)}
                         className="text-red-600 hover:bg-red-50 px-2 py-1 rounded text-xs disabled:cursor-not-allowed disabled:opacity-50">
                   {product.archivedAt ? "Archived" : "Archive"}
                 </button>
               </td>
          </tr>
        ))}
      </tbody>
    </table>
  </>
)
}