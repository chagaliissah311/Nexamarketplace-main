'use client'
import { useEffect, useState } from "react"
import clientLogger from '@/lib/clientLogger'
import { toast } from "react-hot-toast"
import Image from "next/image"
import Loading from "@/components/Loading"

export default function StoreManageProducts() {

    const currency = process.env.NEXT_PUBLIC_CURRENCY_SYMBOL || 'kshs'

    const [loading, setLoading] = useState(true)
    const [products, setProducts] = useState([])
    const [selectedProductId, setSelectedProductId] = useState(null)
    const [availabilityDays, setAvailabilityDays] = useState([])
    const [availabilityLoading, setAvailabilityLoading] = useState(false)

    const fetchProducts = async () => {
        setLoading(true)
        try {
            const res = await fetch("/api/store/products")
            const text = await res.text()
            try {
                const data = JSON.parse(text)
                setProducts(data.products || [])
            } catch {
                clientLogger.error("Invalid JSON response")
                setProducts([])
            }
        } catch (error) {
            clientLogger.error("Products fetch error:", error)
        } finally {
            setLoading(false)
        }
    }

    const fetchAvailability = async (productId) => {
        if (!productId) return
        setAvailabilityLoading(true)
        try {
            const res = await fetch(`/api/store/availability?productId=${encodeURIComponent(productId)}&days=14`)
            const data = await res.json()
            if (res.ok) {
                setSelectedProductId(productId)
                setAvailabilityDays(data.availabilityDays || [])
            }
        } catch (error) {
            clientLogger.error("Availability fetch error:", error)
        } finally {
            setAvailabilityLoading(false)
        }
    }

    const toggleAvailability = async (productId, date) => {
        try {
            const res = await fetch("/api/store/availability", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ productId, date, isBusy: !availabilityDays.find((day) => day.date === date)?.isBusy })
            })
            const data = await res.json()
            if (res.ok) {
                setAvailabilityDays((days) => days.map((day) => day.date === date ? { ...day, isBusy: !day.isBusy, status: !day.isBusy ? "BUSY" : "AVAILABLE", note: !day.isBusy ? "Vendor marked this date as busy" : "Open for booking" } : day))
                toast.success(data.removed ? "Date opened for bookings" : "Date marked as busy")
            } else {
                toast.error(data?.error || "Unable to update availability")
            }
        } catch (error) {
            toast.error("Availability update failed")
        }
    }

    const toggleStock = async (productId) => {
        const product = products.find(p => p.id === productId);
        if (!product) return;

        const res = await fetch("/api/store/products", {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ productId, isAvailable: !product.isAvailable })
        })

        if (res.ok) {
            setProducts(products.map(p => p.id === productId ? { ...p, isAvailable: !p.isAvailable } : p))
        }
    }

    const deleteProduct = async (productId) => {
        if (!confirm("Are you sure you want to delete this product?")) return;

        toast.promise(
            fetch("/api/store/products", {
                method: "DELETE",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ productId })
            }).then(res => {
                if (res.ok) {
                    setProducts(products.filter(p => p.id !== productId))
                }
            }),
            { loading: "Deleting product...", success: "Product deleted", error: "Failed to delete" }
        )
    }

    useEffect(() => {
        fetchProducts()
    }, [])

    if (loading) return <Loading />

    return (
        <>
            <h1 className="text-2xl text-slate-500 mb-5">Manage <span className="text-slate-800 font-medium">Products</span></h1>
            <table className="w-full max-w-4xl text-left ring ring-slate-200 rounded overflow-hidden text-sm">
                <thead className="bg-slate-50 text-gray-700 uppercase tracking-wider">
                    <tr>
                        <th className="px-4 py-3">Name</th>
                        <th className="px-4 py-3 hidden md:table-cell">Description</th>
                        <th className="px-4 py-3 hidden md:table-cell">MRP</th>
                        <th className="px-4 py-3">Price</th>
                        <th className="px-4 py-3">Available</th>
                        <th className="px-4 py-3">Actions</th>
                    </tr>
                </thead>
                <tbody className="text-slate-700">
                    {products.map((product) => (
                        <tr key={product.id} className="border-t border-gray-200 hover:bg-gray-50">
                            <td className="px-4 py-3">
                                <div className="flex gap-2 items-center">
                                    <Image width={40} height={40} className='p-1 shadow rounded cursor-pointer' src={product.images?.[0] || "/placeholder.png"} alt={product.name} />
                                    {product.name}
                                </div>
                            </td>
                            <td className="px-4 py-3 max-w-md text-slate-600 hidden md:table-cell truncate">{product.description}</td>
                            <td className="px-4 py-3 hidden md:table-cell">{currency} {(product.mrp || product.price).toLocaleString()}</td>
                            <td className="px-4 py-3">{currency} {product.price.toLocaleString()}</td>
                            <td className="px-4 py-3">
                                <label className="relative inline-flex items-center cursor-pointer text-gray-900 gap-3">
                                    <input type="checkbox" className="sr-only peer" onChange={() => toast.promise(toggleStock(product.id), { loading: "Updating..." })} checked={product.isAvailable !== false} />
                                    <div className="w-9 h-5 bg-slate-300 rounded-full peer peer-checked:bg-green-600 transition-colors duration-200"></div>
                                    <span className="dot absolute left-1 top-1 w-3 h-3 bg-white rounded-full transition-transform duration-200 ease-in-out peer-checked:translate-x-4"></span>
                                </label>
                            </td>
                            <td className="px-4 py-3">
                                <div className="flex flex-wrap gap-2">
                                    <button onClick={() => fetchAvailability(product.id)} className="text-slate-700 hover:bg-slate-100 px-2 py-1 rounded text-xs">
                                        {availabilityLoading && selectedProductId === product.id ? "Loading..." : "Availability"}
                                    </button>
                                    <button onClick={() => deleteProduct(product.id)} className="text-red-600 hover:bg-red-50 px-2 py-1 rounded text-xs">Delete</button>
                                </div>
                            </td>
                        </tr>
                    ))}
                </tbody>
            </table>
            {selectedProductId && (
                <div className="mt-6 max-w-4xl rounded-xl border border-slate-200 bg-slate-50 p-4">
                    <div className="flex items-center justify-between">
                        <div>
                            <h2 className="text-base font-semibold text-slate-800">Availability planner</h2>
                            <p className="text-sm text-slate-500">Tap any day to toggle it between open and busy.</p>
                        </div>
                        <button onClick={() => setSelectedProductId(null)} className="text-sm text-slate-500 hover:text-slate-800">Close</button>
                    </div>
                    <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
                        {availabilityDays.map((day) => (
                            <button
                                key={day.date}
                                onClick={() => toggleAvailability(selectedProductId, day.date)}
                                className={`rounded-lg border px-3 py-2 text-left text-sm ${day.isBusy ? "border-amber-200 bg-amber-50 text-amber-700" : "border-green-200 bg-green-50 text-green-700"}`}
                            >
                                <div className="font-medium">{day.label}</div>
                                <div className="text-xs uppercase tracking-wide">{day.isBusy ? "Busy" : "Open"}</div>
                            </button>
                        ))}
                    </div>
                </div>
            )}
        </>
    )
}