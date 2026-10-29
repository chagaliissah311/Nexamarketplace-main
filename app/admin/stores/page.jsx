'use client'
import StoreInfo from "@/components/admin/StoreInfo"
import Loading from "@/components/Loading"
import AsyncState from "@/components/ui/AsyncState"
import { useEffect, useState } from "react"
import clientLogger from '@/lib/clientLogger'
import toast from "react-hot-toast"
import StoreAccessManager from "@/components/admin/StoreAccessManager"

export default function AdminStores() {

    const [stores, setStores] = useState([])
    const [loading, setLoading] = useState(true)
    const [error, setError] = useState("")

    const fetchStores = async () => {
        setLoading(true)
        setError("")
        try {
            const res = await fetch("/api/admin/stores")
            const data = await res.json().catch(() => ({}))
            if (!res.ok) throw new Error(data.error || "Unable to load stores")
            setStores(data.stores || [])
        } catch (error) {
            clientLogger.error("Stores fetch error:", error)
            setError(error.message || "Unable to load stores")
            setStores([])
        } finally {
            setLoading(false)
        }
    }

    const updateStoreStatus = async (storeId, newStatus) => {
        const res = await fetch("/api/admin/store", {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ storeId, status: newStatus })
        })
        if (res.ok) {
            // Update the store in our local state
            setStores(prevStores => 
                prevStores.map(store => 
                    store.id === storeId ? { ...store, status: newStatus } : store
                )
            )
            toast.success(`Store ${newStatus}`)
        } else {
            const errorData = await res.json()
            toast.error(errorData.error || "Failed to update store")
        }
    }

    const toggleIsActive = async (storeId) => {
        const res = await fetch("/api/store", {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ storeId, isActive: !stores.find(s => s.id === storeId)?.isActive })
        })
        if (res.ok) {
            setStores(stores.map(s => s.id === storeId ? { ...s, isActive: !s.isActive } : s))
        }
    }

    const updateVerification = async (storeId, status) => {
        const res = await fetch(`/api/admin/landlord-verification/${storeId}`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ status }),
        })
        const data = await res.json().catch(() => ({}))
        if (!res.ok) throw new Error(data.error || "Verification update failed")
        setStores(prev => prev.map(store => store.id === storeId
            ? { ...store, landlordVerification: data.verification }
            : store))
        toast.success(`Landlord verification ${status}`)
    }

    useEffect(() => {
        fetchStores()
    }, [])

    if (loading) return <Loading />

    return (
        <div className="text-slate-500 mb-28">
            <h1 className="text-2xl">All <span className="text-slate-800 font-medium">Stores</span></h1>

            {error ? (
                <div className="mt-8">
                    <AsyncState type="error" title="Could not load stores" message={error} action={<button className="ui-button ui-button-secondary" onClick={fetchStores}>Try again</button>} />
                </div>
            ) : stores.length ? (
                <div className="flex flex-col gap-4 mt-4">
                    {stores.map((store) => (
                        <div key={store.id} className="bg-white border border-slate-200 rounded-lg shadow-sm p-6 flex max-md:flex-col gap-4 md:items-end max-w-4xl" >
                            {/* Store Info */}
                            <StoreInfo store={store} />
                            {store.storeType === "GENERAL" && <a href="/admin/verifications" className="ui-button ui-button-secondary">Review identity photos</a>}

                            {store.storeType === "RENTALS" && (
                                <div className="w-full rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm">
                                    <div className="flex flex-wrap items-center justify-between gap-2">
                                        <h3 className="font-semibold text-slate-800">Landlord verification</h3>
                                        <span className="rounded-full bg-white px-2 py-1 text-xs font-semibold uppercase text-amber-700">
                                            {store.landlordVerification?.status || "missing"}
                                        </span>
                                    </div>
                                    {store.landlordVerification ? (
                                        <>
                                        <div className="mt-3 space-y-1 text-xs text-slate-700">
                                            <p><strong>Landlord:</strong> {store.landlordVerification.landlordFullName || "Not provided"}</p>
                                            <p><strong>National ID:</strong> {store.landlordVerification.nationalIdNumber || "Not provided"}</p>
                                            <p><strong>Property:</strong> {store.landlordVerification.propertyName || "Not provided"}</p>
                                            <p><strong>Ownership details:</strong> {store.landlordVerification.ownershipDetails || "Not provided"}</p>
                                        </div>
                                        <div className="mt-3 flex flex-wrap gap-2">
                                            {[['idFront', 'ID front'], ['idBack', 'ID back'], ['propertyPhoto', 'Property photo'], ['ownership', 'Ownership PDF']].map(([type, label]) => (
                                                <a key={type} href={`/api/admin/landlord-verification/${store.id}?type=${type}`} target="_blank" rel="noreferrer" className="rounded border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100">
                                                    View {label}
                                                </a>
                                            ))}
                                        </div>
                                        </>
                                    ) : <p className="mt-2 text-red-700">No verification documents submitted.</p>}
                                    <div className="mt-3 flex gap-2">
                                        <button onClick={() => toast.promise(updateVerification(store.id, "approved"), { loading: "Approving documents..." })} disabled={!store.landlordVerification} className="rounded bg-green-600 px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-50">Approve documents</button>
                                        <button onClick={() => toast.promise(updateVerification(store.id, "rejected"), { loading: "Rejecting documents..." })} disabled={!store.landlordVerification} className="rounded bg-red-600 px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-50">Reject documents</button>
                                    </div>
                                    <div className="mt-4">
                                        <StoreAccessManager
                                            storeId={store.id}
                                            canGrant={store.status === "approved" && store.isActive && store.landlordVerification?.status === "approved"}
                                        />
                                    </div>
                                </div>
                            )}

                            {/* Actions */}
                            <div className="flex items-center gap-3 pt-2 flex-wrap">
                                <div className="flex-1 flex flex-col sm:flex-row gap-3">
                                    <p>Active</p>
                                    <label className="relative inline-flex items-center cursor-pointer text-gray-900">
                                        <input type="checkbox" className="sr-only peer" onChange={() => toast.promise(toggleIsActive(store.id), { loading: "Updating data..." })} checked={store.isActive || false} />
                                        <div className="w-9 h-5 bg-slate-300 rounded-full peer peer-checked:bg-green-600 transition-colors duration-200"></div>
                                        <span className="dot absolute left-1 top-1 w-3 h-3 bg-white rounded-full transition-transform duration-200 ease-in-out peer-checked:translate-x-4"></span>
                                    </label>
                                </div>
                                <div className="flex gap-2">
                                    {!['approved', 'rejected'].includes(store.status) && (
                                        <button 
                                            onClick={() => toast.promise(updateStoreStatus(store.id, 'approved'), { loading: "Approving..." })}
                                            className="px-4 py-2 bg-green-600 text-white rounded-md hover:bg-green-700 transition-colors disabled:opacity-50"
                                            disabled={store.status === 'approved'}
                                        >
                                            Approve
                                        </button>
                                    )}
                                    {store.status !== 'rejected' && (
                                        <button 
                                            onClick={() => toast.promise(updateStoreStatus(store.id, 'rejected'), { loading: "Rejecting..." })}  
                                            className="px-4 py-2 bg-red-600 text-white rounded-md hover:bg-red-700 transition-colors disabled:opacity-50"
                                            disabled={store.status === 'rejected'}
                                        >
                                            Reject
                                        </button>
                                    )}
                                    {store.status === 'rejected' && (
                                        <button 
                                            onClick={() => toast.promise(updateStoreStatus(store.id, 'pending'), { loading: "Resetting..." })}  
                                            className="px-4 py-2 bg-yellow-600 text-white rounded-md hover:bg-yellow-700 transition-colors"
                                        >
                                            Reset to Pending
                                        </button>
                                    )}
                                        <button
                                            onClick={async () => {
                                                const res = await fetch('/api/admin/store', {
                                                    method: 'DELETE',
                                                    headers: { 'Content-Type': 'application/json' },
                                                    body: JSON.stringify({ storeId: store.id })
                                                })
                                                if (res.ok) {
                                                    setStores(prev => prev.filter(s => s.id !== store.id))
                                                    toast.success('Store removed')
                                                } else {
                                                    const err = await res.json().catch(() => ({}))
                                                    toast.error(err.error || 'Delete failed')
                                                }
                                            }}
                                            className="px-4 py-2 bg-red-700 text-white rounded-md hover:bg-red-800 transition-colors"
                                        >
                                            Delete
                                        </button>
                                </div>
                            </div>
                        </div>
                    ))}
                </div>
            ) : (
                <div className="flex items-center justify-center h-80">
                    <h1 className="text-3xl text-slate-400 font-medium">No stores found</h1>
                </div>
            )}
        </div>
    )
}
