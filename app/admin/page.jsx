"use client"

import Loading from "@/components/Loading"
import OrdersAreaChart from "@/components/OrdersAreaChart"
import TicketSalesTracker from "@/components/admin/TicketSalesTracker"
import { CircleDollarSignIcon, ShoppingBasketIcon, StoreIcon, TagsIcon } from "lucide-react"
import { useEffect, useState } from "react"
import { useRouter } from "next/navigation"

export default function AdminDashboard() {
  const router = useRouter()
  const currency = process.env.NEXT_PUBLIC_CURRENCY_SYMBOL || "kshs"

  const [loading, setLoading] = useState(true)
  const [isAdmin, setIsAdmin] = useState(false)
  const [dashboardData, setDashboardData] = useState({
    products: 0,
    revenue: 0,
    orders: 0,
    stores: 0,
    allOrders: [],
  })

  useEffect(() => {
    const loadDashboard = async () => {
      try {
        const res = await fetch("/api/admin")
        const data = await res.json()
        console.log("API response:", data)

        if (res.ok && data.isAdmin) {
          setIsAdmin(true)
          setDashboardData({
            products: data.products || 0,
            revenue: data.revenue || 0,
            orders: data.orders || 0,
            stores: data.stores || 0,
            allOrders: data.allOrders || [],
          })
        } else {
          // 🚨 Redirect non-admins once, not in a loop
          router.replace("/")
        }
      } catch (error) {
        console.error("Dashboard load error:", error)
        router.replace("/")
      } finally {
        setLoading(false)
      }
    }

    loadDashboard()
  }, [router])

  if (loading) return <Loading />

  if (!isAdmin) return null // prevent rendering before redirect

  const dashboardCardsData = [
    { title: "Total Products", value: dashboardData.products, icon: ShoppingBasketIcon },
    { title: "Total Revenue", value: currency + " " + dashboardData.revenue, icon: CircleDollarSignIcon },
    { title: "Total Orders", value: dashboardData.orders, icon: TagsIcon },
    { title: "Total Stores", value: dashboardData.stores, icon: StoreIcon },
  ]

  return (
    <div className="text-slate-500">
      <h1 className="text-2xl">
        Admin <span className="text-slate-800 font-medium">Dashboard</span>
      </h1>

      <div className="flex flex-wrap gap-5 my-10 mt-4">
        {dashboardCardsData.map((card, index) => (
          <div
            key={index}
            className="flex items-center gap-10 border border-slate-200 p-3 px-6 rounded-lg"
          >
            <div className="flex flex-col gap-3 text-xs">
              <p>{card.title}</p>
              <b className="text-2xl font-medium text-slate-700">{card.value}</b>
            </div>
            <card.icon
              size={50}
              className="w-11 h-11 p-2.5 text-slate-400 bg-slate-100 rounded-full"
            />
          </div>
        ))}
      </div>

      <OrdersAreaChart allOrders={dashboardData.allOrders} />

      <div className="mt-10">
        <TicketSalesTracker />
      </div>
    </div>
  )
}
