'use client'
import { useCallback, useEffect, useState } from "react"
import clientLogger from '@/lib/clientLogger'
import Loading from "../Loading"
import Link from "next/link"
import { ArrowRightIcon } from "lucide-react"
import SellerNavbar from "./StoreNavbar"
import SellerSidebar from "./StoreSidebar"
import { useAuth } from "@clerk/nextjs"
import { usePathname, useRouter } from "next/navigation"
import { Toaster } from "react-hot-toast"
import useSWR from "swr"
import StoreSwitcher from "@/components/vendor/StoreSwitcher"

const fetcher = async (url) => {
    const response = await fetch(url)
    if (!response.ok) throw new Error(`Failed to load active store (${response.status})`)
    return response.json()
}

const StoreLayout = ({ children }) => {

    const { userId, isLoaded } = useAuth()
    const pathname = usePathname()
    const router = useRouter()
    const [isSeller, setIsSeller] = useState(false)
    const [loading, setLoading] = useState(true)
    const [storeInfo, setStoreInfo] = useState(null)
    const [error, setError] = useState(null)
    const [switchingStore, setSwitchingStore] = useState(false)
    const [switchError, setSwitchError] = useState("")
    const { data: activeStoreData, mutate: mutateActiveStore } = useSWR(
        isLoaded && userId ? "/api/store/active" : null,
        fetcher,
        { revalidateOnFocus: true }
    )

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
			const storeRes = await fetch("/api/store/profile", { cache: "no-store" });
			if (storeRes.ok) {
				const storeText = await storeRes.text();
				let storeData = {};
				try {
					storeData = JSON.parse(storeText);
					setStoreInfo(storeData.store || data);
				} catch {
					clientLogger.error("Invalid JSON from /api/store/profile");
				}
			}
		} catch {
			clientLogger.error("Failed to fetch store info");
		}
	} else if (data.status === "pending") {
		setIsSeller(true);
		setError("Your store application is pending approval");
	} else {
		setError("You are not authorized to access this page");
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

    const isRentalStore = storeInfo?.storeType === "RENTALS"

    useEffect(() => {
        const activeStore = activeStoreData?.activeStore
        if (!activeStore) return
        setStoreInfo((current) => ({ ...current, ...activeStore }))
    }, [activeStoreData?.activeStore])

    const switchStore = async (storeId) => {
        setSwitchingStore(true)
        setSwitchError("")
        try {
            const response = await fetch("/api/store/active", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ storeId }),
            })
            const data = await response.json().catch(() => ({}))
            if (!response.ok) throw new Error(data.error || "Could not switch stores")
            await mutateActiveStore(data, { revalidate: false })
            setStoreInfo((current) => ({
                ...current,
                ...data.activeStore,
            }))
        } catch (switchError) {
            setSwitchError(switchError.message || "Could not switch stores")
        } finally {
            setSwitchingStore(false)
        }
    }

    useEffect(() => {
        if (!loading && !isRentalStore && pathname.startsWith('/store/rentals')) {
            router.replace('/store')
        }
    }, [isRentalStore, loading, pathname, router])

    if (!isLoaded || loading) {
        return <Loading />
    }

    if (!userId) {
        return (
        <div className="dashboard-shell min-h-screen flex flex-col items-center justify-center bg-slate-50 text-center px-6">
                <h1 className="text-2xl sm:text-4xl font-semibold text-slate-400">Please sign in to access the store</h1>
                <Link href="/" className="ui-button ui-button-primary mt-8">
                    Go to home <ArrowRightIcon size={18} />
                </Link>
            </div>
        )
    }

    if (!isSeller) {
        return (
            <div className="dashboard-shell min-h-screen flex flex-col items-center justify-center bg-slate-50 text-center px-6">
                <h1 className="text-2xl sm:text-4xl font-semibold text-slate-400">{error || "You are not authorized to access this page"}</h1>
                <Link href="/" className="ui-button ui-button-primary mt-8">
                    Go to home <ArrowRightIcon size={18} />
                </Link>
            </div>
        )
    }

    if (!loading && !isRentalStore && pathname.startsWith('/store/rentals')) {
        return <Loading />
    }

    return (
        <div className="dashboard-shell flex flex-col h-screen bg-slate-50 text-slate-900">
            <Toaster position="top-center" />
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
                    {(activeStoreData?.stores?.length > 1 || switchError) && (
                        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                            <StoreSwitcher
                                stores={activeStoreData?.stores || []}
                                activeStoreId={activeStoreData?.activeStore?.id}
                                onSelect={switchStore}
                                disabled={switchingStore}
                            />
                            {switchError && <p role="alert" className="text-sm text-red-700">{switchError}</p>}
                        </div>
                    )}
                    {children}
                </div>
            </div>
        </div>
    )
}

export default StoreLayout
