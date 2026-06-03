'use client'
import Loading from "@/components/Loading"
import { CircleDollarSignIcon, ShoppingBasketIcon, StarIcon, TagsIcon } from "lucide-react"
import { useRouter } from "next/navigation"
import { useEffect, useState } from "react"

export default function Dashboard() {

    const currency = process.env.NEXT_PUBLIC_CURRENCY_SYMBOL || 'kshs'
    const router = useRouter()

    const [loading, setLoading] = useState(true)
    const [dashboardData, setDashboardData] = useState({
        totalProducts: 0,
        totalEarnings: 0,
        totalOrders: 0,
        ratings: [],
    })

    const dashboardCardsData = [
        { title: 'Total Products', value: dashboardData.totalProducts, icon: ShoppingBasketIcon },
        { title: 'Total Earnings', value: currency + dashboardData.totalEarnings, icon: CircleDollarSignIcon },
        { title: 'Total Orders', value: dashboardData.totalOrders, icon: TagsIcon },
        { title: 'Total Ratings', value: dashboardData.ratings.length, icon: StarIcon },
    ]

    const fetchDashboardData = async () => {
        setLoading(true)
        try {
            const [productsRes, ordersRes] = await Promise.all([
                fetch("/api/store/products"),
                fetch("/api/store/orders")
            ])
            
            const productsText = await productsRes.text()
            const ordersText = await ordersRes.text()
            
            let productsData = { products: [] }
            let ordersData = { orders: [] }
            
            try {
                productsData = JSON.parse(productsText)
            } catch {}
            
            try {
                ordersData = JSON.parse(ordersText)
            } catch {}

            const totalEarnings = ordersData.orders?.reduce((sum, order) => sum + order.total, 0) || 0
            
            let allRatings = []
            if (productsData.products) {
                allRatings = productsData.products.flatMap(p => p.rating || []).filter(Boolean)
            }

            setDashboardData({
                totalProducts: productsData.products?.length || 0,
                totalEarnings,
                totalOrders: ordersData.orders?.length || 0,
                ratings: allRatings.slice(0, 5)
            })
        } catch (error) {
            console.error("Dashboard fetch error:", error)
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

            <div className="flex flex-wrap gap-5 my-10 mt-4">
                {
                    dashboardCardsData.map((card, index) => (
                        <div key={index} className="flex items-center gap-11 border border-slate-200 p-3 px-6 rounded-lg">
                            <div className="flex flex-col gap-3 text-xs">
                                <p>{card.title}</p>
                                <b className="text-2xl font-medium text-slate-700">{card.value}</b>
                            </div>
                            <card.icon size={50} className=" w-11 h-11 p-2.5 text-slate-400 bg-slate-100 rounded-full" />
                        </div>
                    ))
                }
            </div>

            <h2>Total Reviews</h2>

            <div className="mt-5">
                {
                    dashboardData.ratings.length > 0 ? (
                        dashboardData.ratings.map((review, index) => (
                            <div key={index} className="flex max-sm:flex-col gap-5 sm:items-center justify-between py-6 border-b border-slate-200 text-sm text-slate-600 max-w-4xl">
                                <div>
                                    <div className="flex gap-3">
                                        <img src={review.user?.image || "/placeholder.png"} alt="" className="w-10 aspect-square rounded-full bg-slate-100" />
                                        <div>
                                            <p className="font-medium">{review.user?.name || "Anonymous"}</p>
                                            <p className="font-light text-slate-500">{new Date(review.createdAt).toDateString()}</p>
                                        </div>
                                    </div>
                                    <p className="mt-3 text-slate-500 max-w-xs leading-6">{review.review}</p>
                                </div>
                                <div className="flex flex-col justify-between gap-6 sm:items-end">
                                    <div className="flex flex-col sm:items-end">
                                        <p className="text-slate-400">{review.product?.category?.replace(/_/g, ' ') || "N/A"}</p>
                                        <p className="font-medium">{review.product?.name || "Product"}</p>
                                        <div className='flex items-center'>
                                                {Array(5).fill('').map((_, i) => (
                                                    <StarIcon key={i} className='w-3 h-3 sm:w-3.5 sm:h-3.5 md:w-4 md:h-4 text-transparent mt-0.5' fill={review.rating >= i + 1 ? "#00C950" : "#D1D5DB"} />
                                                ))}
                                        </div>
                                    </div>
                                    <button onClick={() => router.push(`/product/${review.productId}`)} className="bg-slate-100 px-5 py-2 hover:bg-slate-200 rounded transition-all">View Product</button>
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