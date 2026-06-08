'use client'
import Loading from "@/components/Loading"
import { CircleDollarSignIcon, ShoppingBasketIcon, StarIcon, TagsIcon } from "lucide-react"
import { useRouter } from "next/navigation"
import { useEffect } from "react"
import useSWR from 'swr' // ✅ Import SWR Hook

// Reusable fetcher helper function
const fetcher = async (url) => {
    const res = await fetch(url)
    if (!res.ok) throw new Error(`API fetch failed with status: ${res.status}`)
    return res.json()
}

export default function Dashboard() {

    const currency = process.env.NEXT_PUBLIC_CURRENCY_SYMBOL || 'kshs'
    const router = useRouter()

    // ✅ SWR Tracking Options Config
    const swrOptions = { 
        refreshInterval: 10000, // Polls background endpoints every 10 seconds automatically
        revalidateOnFocus: true  // Instantly refreshes metrics when switching tabs back to the app
    }

    // ✅ Real-time Auto Polling Data Endpoints
    const { data: productsData, error: productsErr } = useSWR("/api/admin/products", fetcher, swrOptions)
    const { data: ordersData, error: ordersErr } = useSWR("/api/admin/orders", fetcher, swrOptions)

    // Log live network statuses silently to developer terminal console
    useEffect(() => {
        if (productsData || ordersData) {
            console.log("👉 REAL-TIME SYNC - Products Loaded:", !!productsData, " | Orders Loaded:", !!ordersData);
        }
    }, [productsData, ordersData])

    // Render loading indicator placeholder wrapper cleanly on first-load lifecycle state mount
    if (!productsData || !ordersData) {
        if (productsErr || ordersErr) {
            console.error("Dashboard real-time tracking error state:", { productsErr, ordersErr })
        }
        return <Loading />
    }

    // Safe fallback value arrays extraction
    const currentProducts = productsData.products || []
    const currentOrders = ordersData.orders || []

    // Calculate total earnings safely from confirmed checkouts
    const totalEarnings = currentOrders
        .filter(order => order.isPaid === true)
        .reduce((sum, order) => sum + (order.total || 0), 0) || 0

    // Calculate outstanding pending metrics pipeline securely
    const pendingEarnings = currentOrders
        .filter(order => order.isPaid !== true)
        .reduce((sum, order) => sum + (order.total || 0), 0) || 0
    
    // Extract review components safely across inventory models
    const allRatings = currentProducts.flatMap(p => {
        const reviewsArray = p.reviews || p.ratings || p.rating || []
        
        return reviewsArray.map(reviewItem => {
            if (typeof reviewItem === 'number') {
                return {
                    rating: reviewItem,
                    review: "No written review text.",
                    productId: p.id,
                    product: { name: p.name, category: p.category }
                }
            }
            
            return {
                ...reviewItem,
                productId: p.id,
                product: reviewItem.product || { name: p.name, category: p.category }
            }
        })
    }).filter(Boolean)

    // Compute active current average scoring variables
    const totalScore = allRatings.reduce((sum, r) => sum + (r.rating || 0), 0)
    const averageRating = allRatings.length > 0 ? totalScore / allRatings.length : 0

    // Structural metric payload matrix definitions mapped on rendering layers
    const dashboardCardsData = [
        { title: 'Total Products', value: currentProducts.length, icon: ShoppingBasketIcon },
        { title: 'Total Earnings', value: currency + " " + totalEarnings.toLocaleString(), icon: CircleDollarSignIcon },
        { title: 'Pending Earnings', value: currency + " " + pendingEarnings.toLocaleString(), icon: CircleDollarSignIcon },
        { title: 'Total Orders', value: currentOrders.length, icon: TagsIcon },
        { title: 'Average Rating', value: averageRating > 0 ? `${averageRating.toFixed(1)} / 5` : '0.0 / 5', icon: StarIcon },
        { title: 'Total Ratings', value: allRatings.length, icon: StarIcon },
    ]

    return (
        <div className=" text-slate-500 mb-28">
            <h1 className="text-2xl">Seller <span className="text-slate-800 font-medium">Dashboard</span></h1>

            {/* Metrics Dashboard Layout Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5 my-10 mt-4">
                {
                    dashboardCardsData.map((card, index) => (
                        <div key={index} className="flex items-center justify-between border border-slate-200 p-4 px-6 rounded-lg shadow-sm bg-white">
                            <div className="flex flex-col gap-2 text-xs">
                                <p className="text-slate-400 font-medium uppercase tracking-wider">{card.title}</p>
                                <b className="text-2xl font-semibold text-slate-700">{card.value}</b>
                            </div>
                            <card.icon size={44} className="w-11 h-11 p-2 text-slate-500 bg-slate-50 border border-slate-100 rounded-full" />
                        </div>
                    ))
                }
            </div>

            <h2 className="text-lg font-medium text-slate-800 mb-4">Total Reviews</h2>

            {/* Dynamic Customer Review Timeline Feed */}
            <div className="mt-5">
                {
                    allRatings.length > 0 ? (
                        allRatings.slice(0, 5).map((review, index) => (
                            <div key={index} className="flex max-sm:flex-col gap-5 sm:items-center justify-between py-6 border-b border-slate-200 text-sm text-slate-600 max-w-4xl">
                                <div>
                                    <div className="flex gap-3">
                                        <img src={review.user?.image || "/placeholder.png"} alt="" className="w-10 aspect-square rounded-full bg-slate-100 object-cover" />
                                        <div>
                                            <p className="font-medium">{review.user?.name || "Anonymous"}</p>
                                            <p className="font-light text-slate-500">
                                                {review.createdAt ? new Date(review.createdAt).toDateString() : "N/A"}
                                            </p>
                                        </div>
                                    </div>
                                    <p className="mt-3 text-slate-500 max-w-xs leading-6">{review.review || "No review text provided."}</p>
                                </div>
                                <div className="flex flex-col justify-between gap-6 sm:items-end">
                                    <div className="flex flex-col sm:items-end">
                                        <p className="text-slate-400 text-xs">{review.product?.category?.replace(/_/g, ' ') || "N/A"}</p>
                                        <p className="font-medium text-slate-700">{review.product?.name || "Product"}</p>
                                        <div className='flex items-center gap-0.5 mt-1'>
                                                {Array(5).fill('').map((_, i) => (
                                                    <StarIcon key={i} className='w-3.5 h-3.5 text-transparent' fill={review.rating >= i + 1 ? "#00C950" : "#D1D5DB"} />
                                                ))}
                                        </div>
                                    </div>
                                    <button onClick={() => router.push(`/product/${review.productId}`)} className="bg-slate-50 border border-slate-200 px-4 py-1.5 hover:bg-slate-100 rounded text-xs font-medium text-slate-600 transition-all">View Product</button>
                                </div>
                            </div>
                        ))
                    ) : (
                        <p className="text-slate-400 mt-4">No reviews yet</p>
                    )
                }
            </div>
        </div>
    )
}

