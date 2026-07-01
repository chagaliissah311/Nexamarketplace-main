'use client'
import Image from "next/image"
import { useEffect, useState } from "react"
import Link from "next/link"
import { Plus } from "lucide-react"
import Loading from "@/components/Loading"
import { toast } from "react-hot-toast"
import clientLogger from '@/lib/clientLogger'

// Helper component to prevent Next.js Hydration Mismatch Errors
function ClientDate({ dateString }) {
    const [mounted, setMounted] = useState(false)
    
    useEffect(() => {
        setMounted(true)
    }, [])
    
    if (!mounted) {
        return <span className="animate-pulse text-gray-400">Loading date...</span>
    }
    
    return <>{new Date(dateString).toLocaleDateString()}</>
}

export default function StoreRentals() {
    const [rentals, setRentals] = useState([])
    const [loading, setLoading] = useState(true)
    const [selectedRental, setSelectedRental] = useState(null)
    const [isModalOpen, setIsModalOpen] = useState(false)
    const [updatingStatus, setUpdatingStatus] = useState(false)

    const fetchRentals = async () => {
        setLoading(true)
        try {
            const res = await fetch("/api/store/rentals")
            const text = await res.text()
            try {
                const data = JSON.parse(text)
                // Fix 1: Using nullish coalescing to safely fallback without stripping empty arrays
                setRentals(data.rentals ?? data ?? [])
            } catch {
                    clientLogger.error("Invalid JSON response")
                setRentals([])
            }
        } catch (error) {
                clientLogger.error("Rentals fetch error:", error)
            toast.error("Failed to load rental properties")
        } finally {
            setLoading(false)
        }
    }

    const toggleRentalStatus = async (rentalId, currentAvailability) => {
        setUpdatingStatus(true)
        const nextAvailability = !currentAvailability
        
        try {
            const res = await fetch("/api/store/rentals", {
                method: "PATCH",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ rentalId, isAvailable: nextAvailability })
            })
            
            if (res.ok) {
                // Synchronize collection layout map state
                setRentals(rentals.map(r => r.id === rentalId ? { ...r, isAvailable: nextAvailability } : r))
                
                // Keep active details summary dynamic modal view state synced 
                if (selectedRental?.id === rentalId) {
                    setSelectedRental(prev => prev ? { ...prev, isAvailable: nextAvailability } : null)
                }
                toast.success(nextAvailability ? "Unit marked as Vacant" : "Unit marked as Occupied")
            } else {
                toast.error("Could not update unit availability status")
            }
        } catch (error) {
                clientLogger.error("Rental status update error:", error)
            // Fix 2: Toast added for reliable, explicit user feedback during catch operations
            toast.error("Failed to update availability")
        } finally {
            setUpdatingStatus(false)
        }
    }

    const openModal = (rental) => {
        setSelectedRental(rental)
        setIsModalOpen(true)
    }

    const closeModal = () => {
        setSelectedRental(null)
        setIsModalOpen(false)
    }

    useEffect(() => {
        fetchRentals()
    }, [])

    if (loading) return <Loading />

    return (
        <>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 max-w-4xl mb-6">
                <h1 className="text-2xl text-slate-500">
                    Kenyan Rental Houses & <span className="text-slate-800 font-medium">Management</span>
                </h1>
                
                <Link 
                    href="/store/rentals/new" 
                    className="inline-flex items-center gap-2 px-4 py-2 bg-green-600 hover:bg-green-700 text-white rounded-md font-medium text-xs shadow-xs transition-colors self-start sm:self-auto"
                >
                    <Plus size={14} className="stroke-[2.5]" />
                    List New Property
                </Link>
            </div>
            
            {rentals.length === 0 ? (
                <p className="text-gray-500">No managed rental housing properties discovered.</p>
            ) : (
                <div className="overflow-x-auto max-w-4xl rounded-md shadow border border-gray-200">
                    <table className="w-full text-sm text-left text-gray-600">
                        <thead className="bg-gray-50 text-gray-700 text-xs uppercase tracking-wider">
                            <tr>
                                {["Sr. No.", "Property / Unit", "Location", "Monthly Rent", "Status", "Quick Action", "Date Listed"].map((heading, i) => (
                                    <th key={i} className="px-4 py-3">{heading}</th>
                                ))}
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-100">
                            {rentals.map((rental, index) => (
                                <tr
                                    key={rental?.id || index}
                                    className="hover:bg-gray-50 transition-colors duration-150 cursor-pointer"
                                    onClick={() => openModal(rental)}
                                >
                                    <td className="pl-6 text-green-600 font-medium">
                                        {index + 1}
                                    </td>
                                    <td className="px-4 py-3 font-medium text-slate-700">
                                        {rental?.name || "Unnamed Unit Property"}
                                    </td>
                                    <td className="px-4 py-3 text-slate-500">
                                        {rental?.location || "Eldoret"}
                                    </td>
                                    <td className="px-4 py-3 font-semibold text-slate-800">
                                        Ksh {rental?.price || 0}
                                    </td>
                                    <td className="px-4 py-3">
                                        <span className={`px-2 py-1 rounded-full text-xs font-medium capitalize ${
                                            rental?.isAvailable 
                                                ? 'bg-green-100 text-green-700' 
                                                : 'bg-red-100 text-red-700'
                                        }`}>
                                            {rental?.isAvailable ? "Vacant" : "Occupied"}
                                        </span>
                                    </td>
                                    <td className="px-4 py-3" onClick={(e) => e.stopPropagation()}>
                                        <button
                                            disabled={updatingStatus}
                                            onClick={() => toggleRentalStatus(rental.id, !!rental?.isAvailable)}
                                            className={`px-3 py-1 text-xs font-semibold rounded-md shadow-xs transition-colors border ${
                                                rental?.isAvailable 
                                                    ? "bg-red-50 hover:bg-red-100 text-red-700 border-red-200" 
                                                    : "bg-green-50 hover:bg-green-100 text-green-700 border-green-200"
                                            }`}
                                        >
                                            {rental?.isAvailable ? "Mark Occupied" : "Mark Vacant"}
                                        </button>
                                    </td>
                                    <td className="px-4 py-3 text-gray-500 whitespace-nowrap">
                                        {rental?.createdAt ? <ClientDate dateString={rental.createdAt} /> : "No Date"}
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            )}

            {/* Detailed Properties Modal Info Panel */}
            {isModalOpen && selectedRental && (
                <div onClick={closeModal} className="fixed inset-0 flex items-center justify-center bg-black/50 text-slate-700 text-sm backdrop-blur-xs z-50 p-4">
                    <div onClick={e => e.stopPropagation()} className="bg-white rounded-lg shadow-lg max-w-2xl w-full p-6 relative max-h-[90vh] overflow-y-auto">
                        <h2 className="text-xl font-semibold text-slate-900 mb-4 text-center">
                            Rental Listing Asset Overview
                        </h2>

                        <div className="mb-4 flex flex-col sm:flex-row gap-4 bg-slate-50 p-4 rounded-lg items-center">
                            <Image
                                src={selectedRental?.images?.[0] || "/placeholder-media.png"}
                                alt={selectedRental?.name || "Rental Asset"}
                                width={96}
                                height={96}
                                className="w-24 h-24 object-cover rounded shadow border bg-white"
                            />
                            <div className="flex-1 text-center sm:text-left">
                                <h3 className="text-lg font-bold text-slate-800">{selectedRental?.name || "Creative Housing Asset"}</h3>
                                <p className="text-gray-500 text-xs mt-1">Location Context: {selectedRental?.location || "Not specified"}</p>
                                <p className="text-xs mt-2">
                                    <span className="bg-green-100 text-green-800 px-2 py-0.5 rounded capitalize font-medium">
                                        {selectedRental?.category ? selectedRental.category.replace(/_/g, ' ').toLowerCase() : "Kenyan Rental Houses"}
                                    </span>
                                </p>
                            </div>
                        </div>

                        <div className="mb-4 bg-white border rounded-lg p-4 space-y-2 shadow-xs">
                            <h4 className="font-semibold text-slate-800 border-b pb-1">Property Parameters</h4>
                            <p><span className="text-slate-500 font-medium">Monthly Assessment Rate:</span> Ksh {selectedRental?.price || 0}</p>
                            <p>
                                <span className="text-slate-500 font-medium">Availability Status:</span>{' '}
                                <span className={`font-bold uppercase tracking-wider ${selectedRental?.isAvailable ? 'text-green-600' : 'text-red-600'}`}>
                                    {selectedRental?.isAvailable ? 'VACANT (AVAILABLE)' : 'OCCUPIED'}
                                </span>
                            </p>
                            {selectedRental?.description && (
                                <p className="text-xs text-slate-600 bg-slate-50 p-2 rounded mt-2">
                                    <span className="font-semibold block text-slate-700">Description:</span>
                                    {selectedRental.description}
                                </p>
                            )}
                        </div>

                        <div className="mb-6 text-xs text-gray-500 pt-2 flex justify-between border-t">
                            <p>Listing Registry ID: <code className="bg-slate-100 px-1 rounded font-mono">{selectedRental?.id}</code></p>
                            <p>Created Date: {selectedRental?.createdAt ? <ClientDate dateString={selectedRental.createdAt} /> : "N/A"}</p>
                        </div>

                        {/* Status Management Row Controls */}
                        <div className="border-t pt-4 flex items-center justify-between">
                            <div className="flex items-center gap-2">
                                <span className="text-xs font-medium text-slate-500">Quick Availability Shift:</span>
                                <button 
                                    disabled={updatingStatus}
                                    onClick={() => toggleRentalStatus(selectedRental.id, !!selectedRental?.isAvailable)}
                                    className={`px-4 py-2 font-bold text-xs rounded shadow-xs transition-colors border ${
                                        selectedRental?.isAvailable 
                                            ? 'bg-red-50 hover:bg-red-100 text-red-700 border-red-200' 
                                            : 'bg-green-50 hover:bg-green-100 text-green-700 border-green-200'
                                    }`}
                                >
                                    {selectedRental?.isAvailable ? 'Mark As Occupied' : 'Mark As Vacant'}
                                </button>
                            </div>

                            <button 
                                onClick={closeModal} 
                                className="px-5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-medium rounded-lg transition-colors text-xs"
                            >
                                Close Details
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </>
    )
}