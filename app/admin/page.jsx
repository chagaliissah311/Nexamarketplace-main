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

  // 1. ALL HOOKS DECLARATIONS MUST BE AT THE TOP LEVEL
  const [loading, setLoading] = useState(true)
  const [isAdmin, setIsAdmin] = useState(false)
  const [products, setProducts] = useState([])
  const [dashboardData, setDashboardData] = useState({
    products: 0,
    revenue: 0,
    orders: 0,
    stores: 0,
    allOrders: [],
  })

  // Hook for overall Dashboard stats data
  useEffect(() => {
    const loadDashboard = async () => {
      try {
        const res = await fetch("/api/admin")
        const data = await res.json()
        console.log("API response:", res.status, data)

        if (res.ok) {
          setIsAdmin(true)
          setDashboardData({
            products: data.products || 0,
            revenue: data.revenue || 0,
            orders: data.orders || 0,
            stores: data.stores || 0,
            allOrders: data.allOrders || [],
          })
        } else {
          console.warn("Admin check failed:", res.status, data)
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

  // Hook for detailed products list
  useEffect(() => {
    if (!isAdmin) return
    fetch("/api/admin/products")
      .then(res => res.json())
      .then(data => setProducts(data.products || []))
      .catch(err => console.error("Error fetching admin products list:", err))
  }, [isAdmin])


  // 2. CONDITIONAL EARLY RETURNS COME AFTER ALL HOOKS
  if (loading) return <Loading />

  if (!isAdmin) return null // prevent rendering before redirect


  // 3. SECURE LOCAL VARIABLES MAPPING AFTER CHECKS
  const dashboardCardsData = [
    { title: "Total Products", value: dashboardData.products, icon: ShoppingBasketIcon },
    { title: "Total Revenue", value: currency + " " + dashboardData.revenue, icon: CircleDollarSignIcon },
    { title: "Total Orders", value: dashboardData.orders, icon: TagsIcon },
    { title: "Total Stores", value: dashboardData.stores, icon: StoreIcon },
  ]


  // 4. MAIN JSX VIEW LAYOUT
  return (
    <div className="text-slate-500">
      <h1 className="text-2xl">
        Admin <span className="text-slate-800 font-medium">Dashboard</span>
      </h1>

      {/* Metrics Cards Grid Layout */}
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

      {/* Charts Visualization Layout */}
      <OrdersAreaChart allOrders={dashboardData.allOrders} />

      {/* Recent Products Table Layout Section */}
      {products.length > 0 && (
        <div className="mt-10 overflow-x-auto border border-slate-200 rounded-lg">
          <table className="w-full text-left text-sm border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-700 font-medium">
                <th className="p-3">Product Name</th>
                <th className="p-3">Category</th>
                <th className="p-3">Price</th>
                <th className="p-3">Store</th>
                <th className="p-3">Created At</th>
                <th className="p-3">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {products.slice(0, 10).map(p => (
                <tr key={p.id} className="hover:bg-slate-50/50 transition">
                  <td className="p-3 font-medium text-slate-700">{p.name}</td>
                  <td className="p-3">{p.category?.replace(/_/g, ' ')}</td>
                  <td className="p-3">kshs {p.price?.toLocaleString()}</td>
                  <td className="p-3">{p.store?.name || "Direct"}</td>
                  <td className="p-3">{p.createdAt ? new Date(p.createdAt).toLocaleDateString() : 'N/A'}</td>
                  <td className="p-3">
                    <span className={`px-2 py-0.5 rounded text-xs font-medium ${p.isAvailable ? 'bg-green-50 text-green-700 border border-green-200' : 'bg-slate-100 text-slate-600'}`}>
                      {p.isAvailable ? "Active" : "Hidden"}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Sub-component Area */}
      <div className="mt-10">
        <TicketSalesTracker />
      </div>
    </div>
  )
}

