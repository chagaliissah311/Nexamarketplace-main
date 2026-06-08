'use client'
import Loading from "@/components/Loading"
import { CircleDollarSignIcon, ShoppingBasketIcon, StarIcon, TagsIcon } from "lucide-react"
import { useRouter } from "next/navigation"
import { useEffect, useState } from "react"

export default function Dashboard() {

    const currency = process.env.NEXT_PUBLIC_CURRENCY_SYMBOL || 'kshs'
    const router = useRouter()

    const [loading, setLoading] = useState(true)
    // ✅ ADDED: Added fields to track pending earnings and average score metric parameters 
    const [dashboardData, setDashboardData] = useState({
        totalProducts: 0,
        totalEarnings: 0,
        pendingEarnings: 0,
        totalOrders: 0,
        averageRating: 0,
        ratings: [],
    })

    // ✅ UPDATED: Dynamic matrix cards expanded to showcase metrics for clarity
    const dashboardCardsData = [
        { title: 'Total Products', value: dashboardData.totalProducts, icon: ShoppingBasketIcon },
        { title: 'Total Earnings', value: currency + " " + dashboardData.totalEarnings.toLocaleString(), icon: CircleDollarSignIcon },
        { title: 'Pending Earnings', value: currency + " " + dashboardData.pendingEarnings.toLocaleString(), icon: CircleDollarSignIcon },
        { title: 'Total Orders', value: dashboardData.totalOrders, icon: TagsIcon },
        { title: 'Average Rating', value: dashboardData.averageRating > 0 ? `${dashboardData.averageRating.toFixed(1)} / 5` : '0.0 / 5', icon: StarIcon },
        { title: 'Total Ratings', value: dashboardData.ratings.length, icon: StarIcon },
    ]

    const fetchDashboardData = async () => {
        setLoading(true)
        try {
            // Fetch endpoints concurrently to optimize dashboard loading times
            const [productsRes, ordersRes] = await Promise.all([
                fetch("/api/admin/products"),
                fetch("/api/admin/orders")
            ])

            if (!productsRes.ok || !ordersRes.ok) {
                throw new Error("Failed to load backend metrics components cleanly")
            }

            const productsData = await productsRes.json()
            const ordersData = await ordersRes.json()
            
            const currentProducts = productsData.products || []
            const currentOrders = ordersData.orders || []

            // Filter out unpaid entries before aggregating final total earnings
            const totalEarnings = currentOrders
                .filter(order => order.isPaid === true)
                .reduce((sum, order) => sum + (order.total || 0), 0) || 0

            // ✅ ADDED: Aggregate pending pipeline numbers from order logs where payments remain open
            const pendingEarnings = currentOrders
                .filter(order => order.isPaid !== true)
                .reduce((sum, order) => sum + (order.total || 0), 0) || 0
            
            // Extract, flatten, and filter out falsy ratings values from product schema tracks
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

            // ✅ ADDED: Math parser calculation processing to compute accurate average metrics 
            const totalScore = allRatings.reduce((sum, r) => sum + (r.rating || 0), 0)
            const averageRating = allRatings.length > 0 ? totalScore / allRatings.length : 0

            setDashboardData({
                totalProducts: currentProducts.length,
                totalEarnings,
                pendingEarnings,
                totalOrders: currentOrders.length,
                averageRating,
                ratings: allRatings.slice(0, 5) // Limit feed display preview safely
            })
        } catch (error) {
            console.error("Dashboard fetch error layout sequence crash:", error)
        } finally {
            setLoading(false)
        }
    }

    useEffect(() => {
        fetchDashboardData()
    }, [])

    if (loading) return <Loading />

    return (
        <div className=" text-slate-500 mb-28">
            <h1 className="text-2xl">Seller <span className="text-slate-800 font-medium">Dashboard</span></h1>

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

            <div className="mt-5">
                {
                    dashboardData.ratings.length > 0 ? (
                        dashboardData.ratings.map((review, index) => (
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
