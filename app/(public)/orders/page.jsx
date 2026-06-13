'use client'
import PageTitle from "@/components/PageTitle"
import { useEffect, useState } from "react";
import OrderItem from "@/components/OrderItem";
import Loading from "@/components/Loading";

export default function Orders() {
    const [orders, setOrders] = useState([]);
    const [loading, setLoading] = useState(true);

    const fetchOrders = async () => {
        setLoading(true)
        try {
            const res = await fetch("/api/user/orders")
            const text = await res.text()
            try {
                const data = JSON.parse(text)
                setOrders(data.orders || [])
            } catch {
                console.error("Invalid JSON response")
            }
        } catch (error) {
            console.error("Orders fetch error:", error)
        } finally {
            setLoading(false)
        }
    }

    useEffect(() => {
        fetchOrders()
    }, []);

    if (loading) return <Loading />

    return (
        <div className="min-h-[70vh] px-4 sm:px-6">
            {orders.length > 0 ? (
                <div className="my-12 max-w-5xl mx-auto">
                    <PageTitle 
                        heading="My Purchases" 
                        text={`Showing your total ${orders.length} orders`} 
                        linkText={'Go to home'} 
                    />

                    {/* --- INTEGRATED ORDERS OVERVIEW GRID --- */}
                    <div className="mt-8 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                        {orders.map((order) => (
                            <div key={`summary-${order.id}`} className="flex items-center justify-between p-4 border border-slate-200 rounded-xl bg-white shadow-xs hover:border-slate-300 transition-all">
                                <div>
                                    <p className="text-sm font-semibold text-slate-800">Order #{order.id ? order.id.slice(-8).toUpperCase() : 'N/A'}</p>
                                    <p className="text-xs font-medium text-gray-500 mt-0.5">Total: Ksh {order.total || 0}</p>
                                </div>
                                
                                <div>
                                    <span className={`px-2.5 py-1 rounded-full text-[11px] font-bold tracking-wide uppercase ${
                                        order.status === 'COMPLETED' || order.status === 'DELIVERED' ? 'bg-green-100 text-green-700' :
                                        order.status === 'CANCELLED' ? 'bg-red-100 text-red-700' :
                                        'bg-amber-100 text-amber-700'
                                    }`}>
                                        {order.status === 'COMPLETED' || order.status === 'DELIVERED' ? 'Delivered' : (order.status?.toLowerCase() || 'pending')}
                                    </span>
                                </div>
                            </div>
                        ))}
                    </div>

                    {/* Detailed Layout Breakdown Table Container */}
                    <div className="mt-8 overflow-x-auto border border-slate-200 rounded-xl shadow-xs bg-white">
                        <table className="w-full text-sm text-left text-slate-500 min-w-[600px]">
                            <thead className="bg-slate-50 text-slate-700 text-xs uppercase tracking-wider border-b border-slate-200">
                                <tr>
                                    <th className="px-6 py-4">Purchased Item(s)</th>
                                    <th className="px-6 py-4 text-center max-md:hidden">Fulfillment Status</th>
                                    <th className="px-6 py-4 text-center max-md:hidden">Total Price</th>
                                    <th className="px-6 py-4 text-right max-md:hidden">Date Ordered</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                                {orders.map((order) => (
                                    <OrderItem order={order} key={order.id} />
                                ))}
                            </tbody>
                        </table>
                    </div>
                </div>
            ) : (
                <div className="min-h-[60vh] flex flex-col items-center justify-center text-slate-400 gap-2">
                    <h1 className="text-xl sm:text-2xl font-medium text-slate-600">You haven't ordered any items yet</h1>
                    <p className="text-sm text-slate-400">Your custom booked studio slots and media downloads will show up right here.</p>
                </div>
            )}
        </div>
    )
}