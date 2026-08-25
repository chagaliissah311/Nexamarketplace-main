'use client'
import { storesDummyData } from "@/assets/assets"
import StoreInfo from "@/components/admin/StoreInfo"
import Loading from "@/components/Loading"
import { useEffect, useState } from "react"
import toast from "react-hot-toast"
import clientLogger from '@/lib/clientLogger'

export default function AdminApprove() {

    const [stores, setStores] = useState([])
    const [loading, setLoading] = useState(true)

    const fetchStores = async () => {
        setLoading(true)
        try {
            const res = await fetch("/api/admin/stores")
            const text = await res.text()
            try {
                const data = JSON.parse(text)
                setStores(data.stores || [])
            } catch {
                clientLogger.error("Invalid JSON response")
                setStores([])
            }
        } catch (error) {
            clientLogger.error("Pending stores fetch error:", error)
        } finally {
            setLoading(false)
        }
    }

    const handleApprove = async ({ storeId, status }) => {
        const res = await fetch("/api/admin/store", {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ storeId, status })
        })
        if (res.ok) {
            setStores(stores.filter(s => s.id !== storeId))
        }
    }

    useEffect(() => {
        fetchStores()
    }, [])

    if (loading) return <Loading />

    return (
        <div className="text-slate-500 mb-28">
            <h1 className="text-2xl">Approve <span className="text-slate-800 font-medium">Stores</span></h1>

            {stores.length ? (
                <div className="flex flex-col gap-4 mt-4">
                    {stores.map((store) => (
                        <div key={store.id} className="bg-white border rounded-lg shadow-sm p-6 flex max-md:flex-col gap-4 md:items-end max-w-4xl" >
                            {/* Store Info */}
                            <StoreInfo store={store} />

                            {/* Document Verification for Rental Stores */}
                            {store.storeType === "RENTALS" && (
                                <div className="w-full rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm">
                                    <div className="flex flex-wrap items-center justify-between gap-2">
                                        <h3 className="font-semibold text-slate-800">Landlord verification documents</h3>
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
                                </div>
                            )}

                            {/* Actions */}
                            <div className="flex gap-3 pt-2 flex-wrap">
                                <button onClick={() => toast.promise(handleApprove({ storeId: store.id, status: 'approved' }), { loading: "approving" })} className="px-4 py-2 bg-green-600 text-white rounded hover:bg-green-700 text-sm" >
                                    Approve
                                </button>
                                <button onClick={() => toast.promise(handleApprove({ storeId: store.id, status: 'rejected' }), { loading: 'rejecting' })} className="px-4 py-2 bg-slate-500 text-white rounded hover:bg-slate-600 text-sm" >
                                    Reject
                                </button>
                            </div>
                        </div>
                    ))}

                </div>) : (
                <div className="flex items-center justify-center h-80">
                    <h1 className="text-3xl text-slate-400 font-medium">No Application Pending</h1>
                </div>
            )}
        </div>
    )
}