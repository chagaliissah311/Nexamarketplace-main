'use client'
import { useCallback, useEffect, useState } from "react"
import clientLogger from '@/lib/clientLogger'
import Loading from "../Loading"
import Link from "next/link"
import { ArrowRightIcon } from "lucide-react"
import SellerNavbar from "./StoreNavbar"
import SellerSidebar from "./StoreSidebar"
import { useAuth } from "@clerk/nextjs"

const StoreLayout = ({ children }) => {

    const { userId, isLoaded } = useAuth()
    const [isSeller, setIsSeller] = useState(false)
    const [loading, setLoading] = useState(true)
    const [storeInfo, setStoreInfo] = useState(null)
    const [error, setError] = useState(null)

    const fetchIsSeller = useCallback(async () => {
        if (!isLoaded || !userId) {
            setLoading(false)
            return
        }

        try {
            const res = await fetch("/api/store/create")
            const text = await res.text()
            let data = {}
            try {
                data = JSON.parse(text)
            } catch {
                clientLogger.error("Invalid JSON from /api/store/create")
            }
            
            if (data.status === "approved") {
                setIsSeller(true)
                try {
                    const storeRes = await fetch("/api/store")
                    if (storeRes.ok) {
                        const storeText = await storeRes.text()
                        let storeData = {}
                        try {
                            storeData = JSON.parse(storeText)
                            // ⚡ The DB payload now passes store structure fields down: e.g. storeData.store.storeType
                            setStoreInfo(storeData.store || data)
                        } catch {
                            clientLogger.error("Invalid JSON from /api/store")
                        }
                    }
                } catch {
                    clientLogger.error("Failed to fetch store info")
                }
            } else if (data.status === "pending") {
                setError("Your store application is pending approval")
            } else {
                setError("You are not authorized to access this page")
            }
        } catch (err) {
            setError("Failed to verify seller status")
        } finally {
            setLoading(false)
        }
    }, [isLoaded, userId])

    useEffect(() => {
        fetchIsSeller()
    }, [fetchIsSeller])

    if (!isLoaded || loading) {
        return <Loading />
    }

    if (!userId) {
        return (
            <div className="min-h-screen flex flex-col items-center justify-center text-center px-6">
                <h1 className="text-2xl sm:text-4xl font-semibold text-slate-400">Please sign in to access the store</h1>
                <Link href="/" className="bg-slate-700 text-white flex items-center gap-2 mt-8 p-2 px-6 max-sm:text-sm rounded-full">
                    Go to home <ArrowRightIcon size={18} />
                </Link>
            </div>
        )
    }

    if (!isSeller) {
        return (
            <div className="min-h-screen flex flex-col items-center justify-center text-center px-6">
                <h1 className="text-2xl sm:text-4xl font-semibold text-slate-400">{error || "You are not authorized to access this page"}</h1>
                <Link href="/" className="bg-slate-700 text-white flex items-center gap-2 mt-8 p-2 px-6 max-sm:text-sm rounded-full">
                    Go to home <ArrowRightIcon size={18} />
                </Link>
            </div>
        )
    }

    // ⚡ EXTRACT TYPE TYPE CONDITIONALS: Safe fallback fallback setup if fields aren't completely initialized yet
    const isRentalStore = storeInfo?.storeType === "RENTALS"

    return (
        <div className="flex flex-col h-screen">
            {/* You can pass down the type property if your global header links ever change contextual layout rules too */}
            <SellerNavbar storeType={storeInfo?.storeType || "GENERAL"} />
            
            <div className="flex flex-1 items-start h-full overflow-y-scroll no-scrollbar">
                {/* 🔐 OPTION A: Passing the object into the sidebar lets you handle the condition internally via props: 
                  e.g., if (storeInfo.storeType === 'RENTALS') render rental links 
                */}
                <SellerSidebar storeInfo={storeInfo} />

                {/* 🔐 OPTION B: Dynamic inline wrapper layout swapping for different presentation styles
                */}
                <div className={`flex-1 h-full p-5 lg:pl-12 lg:pt-12 overflow-y-scroll ${isRentalStore ? 'bg-slate-50/50' : 'bg-white'}`}>
                    {isRentalStore && (
                        <div className="mb-4 inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></span>
                          Kenyan Rental Management Mode
                        </div>
                    )}
                    {children}
                </div>
            </div>
        </div>
    )
}

export default StoreLayout