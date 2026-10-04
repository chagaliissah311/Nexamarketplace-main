'use client'
import Image from "next/image"
import { useCallback, useEffect, useState } from "react"
import clientLogger from '@/lib/clientLogger'
import Loading from "@/components/Loading"
import RentalViewingDetails from "@/components/RentalViewingDetails"

// Helper component to prevent Next.js Hydration Mismatch Errors
function ClientDate({ dateString }) {
    const [mounted, setMounted] = useState(false)
    
    useEffect(() => {
        setMounted(true)
    }, [])
    
    if (!mounted) {
        return <span className="animate-pulse text-gray-400">Loading date...</span>
    }
    
    return <>{new Date(dateString).toLocaleDateString()}</>
}

export default function StoreOrders() {
    const [orders, setOrders] = useState([])
    const [loading, setLoading] = useState(true)
    const [selectedOrder, setSelectedOrder] = useState(null)
    const [isModalOpen, setIsModalOpen] = useState(false)
    const [updatingStatus, setUpdatingStatus] = useState(false)

    const fetchOrders = useCallback(async (background = false) => {
        if (!background) setLoading(true)
        try {
            const res = await fetch("/api/store/orders", { cache: "no-store" })
            const text = await res.text()
            try {
                const data = JSON.parse(text)
                const nextOrders = data.orders || []
                setOrders(nextOrders)
                setSelectedOrder((current) => current
                    ? nextOrders.find((order) => order.id === current.id) || current
                    : null)
            } catch {
                clientLogger.error("Invalid JSON response")
                setOrders([])
            }
        } catch (error) {
            clientLogger.error("Orders fetch error:", error)
        } finally {
            if (!background) setLoading(false)
        }
    }, [])

    const updateOrderStatus = async (orderId, status) => {
        setUpdatingStatus(true)
        try {
            const res = await fetch("/api/store/orders", {
                method: "PATCH",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ orderId, status })
            })
            if (res.ok) {
                setOrders(prev => prev.map(o => o.id === orderId ? { ...o, status } : o))
                setSelectedOrder(prev => prev?.id === orderId ? { ...prev, status } : prev)
            }
        } catch (error) {
            clientLogger.error("Order update error:", error)
        } finally {
            setUpdatingStatus(false)
        }
    }

    const openModal = (order) => {
        setSelectedOrder(order)
        setIsModalOpen(true)
    }

    const closeModal = () => {
        setSelectedOrder(null)
        setIsModalOpen(false)
    }

    const isAwaitingPayment = (order) => {
        if (!order) return false
        if (order.isPaid) return false
        const expiresAt = order.paymentExpiresAt ? new Date(order.paymentExpiresAt) : null
        return expiresAt && expiresAt > new Date() && ['BOOKING_REQUESTED', 'ORDER_PLACED', 'VIEWING_SCHEDULED'].includes(order.status)
    }

    const isExpiredOrder = (order) => {
        if (!order) return false
        const expiresAt = order.paymentExpiresAt ? new Date(order.paymentExpiresAt) : null
        return order.status === 'EXPIRED' || (!order.isPaid && expiresAt && expiresAt < new Date())
    }

    const getOrderStatusBadge = (order) => {
        if (isAwaitingPayment(order)) return { text: 'Awaiting payment', className: 'bg-indigo-100 text-indigo-700 border border-indigo-200' }
        if (isExpiredOrder(order)) return { text: 'Expired', className: 'bg-red-100 text-red-700 border border-red-200' }
        if (order.status === 'CONFIRMED') return { text: 'Confirmed', className: 'bg-yellow-100 text-yellow-700' }
        if (order.status === 'COMPLETED') return { text: 'Completed', className: 'bg-green-100 text-green-700' }
        if (order.status === 'VIEWING_SCHEDULED') return { text: 'Scheduled', className: 'bg-blue-100 text-blue-700' }
        if (order.status === 'VIEWING_COMPLETED') return { text: 'Completed', className: 'bg-purple-100 text-purple-700' }
        if (order.status === 'CANCELLED') return { text: 'Cancelled', className: 'bg-red-100 text-red-700' }
        return { text: order.status ? order.status.split('_').join(' ').toLowerCase() : 'pending', className: 'bg-slate-100 text-slate-700' }
    }

    useEffect(() => {
        fetchOrders()
    }, [fetchOrders])

    useEffect(() => {
        const hasPendingPayment = orders.some((order) => {
            if (order?.isPaid || !order?.paymentExpiresAt) return false
            return new Date(order.paymentExpiresAt) > new Date()
        })
        if (!hasPendingPayment) return

        const poll = setInterval(() => fetchOrders(true), 30000)
        return () => clearInterval(poll)
    }, [fetchOrders, orders])

    if (loading) return <Loading />

    return (
        <>
            <h1 className="text-2xl text-slate-500 mb-5">
                Studio & Booking <span className="text-slate-800 font-medium">Orders</span>
            </h1>
            
            {orders.length === 0 ? (
                <p className="text-gray-500">No house bookings found</p>
            ) : (
                <>
                    {(orders.filter(isAwaitingPayment).length > 0 || orders.filter(isExpiredOrder).length > 0) && (
                        <div className="mb-4 space-y-2 max-w-4xl rounded-lg border border-slate-200 bg-slate-50 p-4">
                            {orders.filter(isAwaitingPayment).length > 0 && (
                                <div className="rounded-lg bg-indigo-50 border border-indigo-200 px-4 py-3 text-indigo-700 text-sm">
                                    You have {orders.filter(isAwaitingPayment).length} booking{orders.filter(isAwaitingPayment).length === 1 ? '' : 's'} awaiting payment.
                                </div>
                            )}
                            {orders.filter(isExpiredOrder).length > 0 && (
                                <div className="rounded-lg bg-red-50 border border-red-200 px-4 py-3 text-red-700 text-sm">
                                    You have {orders.filter(isExpiredOrder).length} expired booking{orders.filter(isExpiredOrder).length === 1 ? '' : 's'}. Please review them and update order status.
                                </div>
                            )}
                        </div>
                    )}
                    <div className="overflow-x-auto max-w-4xl rounded-md shadow border border-gray-200">
                    <table className="w-full text-sm text-left text-gray-600">
                        <thead className="bg-gray-50 text-gray-700 text-xs uppercase tracking-wider">
                            <tr>
                                {["Sr. No.", "Student / Buyer", "Total", "Payment", "Coupon", "Status", "Date"].map((heading, i) => (
                                    <th key={i} className="px-4 py-3">{heading}</th>
                                ))}
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-100">
                            {orders.map((order, index) => (
                                <tr
                                    key={order?.id || index}
                                    className="hover:bg-gray-50 transition-colors duration-150 cursor-pointer"
                                    onClick={() => openModal(order)}
                                >
                                    <td className="pl-6 text-purple-600 font-medium">
                                        {index + 1}
                                    </td>
                                    <td className="px-4 py-3 font-medium text-slate-700">
                                        {order?.user?.name || "Unknown Student"}
                                    </td>
                                    <td className="px-4 py-3 font-semibold text-slate-800">
                                        Ksh {order?.total || 0}
                                    </td>
                                    <td className="px-4 py-3">{order?.paymentMethod || "N/A"}</td>
                                    <td className="px-4 py-3">
                                        {order?.isCouponUsed ? (
                                            <span className="bg-green-100 text-green-700 text-xs px-2 py-1 rounded-full font-medium">
                                                {order?.coupon?.code}
                                            </span>
                                        ) : (
                                            "—"
                                        )}
                                    </td>
                                    <td className="px-4 py-3">
                                        {(() => {
                                            const badge = getOrderStatusBadge(order)
                                            return (
                                                <span className={`px-2 py-1 rounded-full text-xs font-medium capitalize ${badge.className}`}>
                                                    {badge.text}
                                                </span>
                                            )
                                        })()}
                                    </td>
                                    <td className="px-4 py-3 text-gray-500 whitespace-nowrap">
                                        {order?.createdAt ? <ClientDate dateString={order.createdAt} /> : "No Date"}
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
                </>
            )}

            {/* Modal */}
            {isModalOpen && selectedOrder && (
                <div onClick={closeModal} className="fixed inset-0 flex items-center justify-center bg-black/50 text-slate-700 text-sm backdrop-blur-xs z-50 p-4">
                    <div onClick={e => e.stopPropagation()} className="bg-white rounded-lg shadow-lg max-w-2xl w-full p-6 relative max-h-[90vh] overflow-y-auto">
                        <h2 className="text-xl font-semibold text-slate-900 mb-4 text-center">
                            Booking & Asset Details
                        </h2>

                        <div className="mb-4 bg-slate-50 p-3 rounded-lg">
                            <h3 className="font-semibold mb-2 text-slate-800">Student Details</h3>
                            <p><span className="text-purple-700 font-medium">Name:</span> {selectedOrder?.user?.name || "N/A"}</p>
                            <p><span className="text-purple-700 font-medium">Email:</span> {selectedOrder?.user?.email || "N/A"}</p>
                            <p><span className="text-purple-700 font-medium">Phone:</span> {selectedOrder?.user?.phoneNumber || selectedOrder?.paymentPhone || selectedOrder?.mpesaPhone || "N/A"}</p>
                        </div>

                        {selectedOrder.orderItems?.some((item) => item.product?.category === 'KENYAN_RENTAL_HOUSES') && (
                            <section className="mb-4 rounded-lg bg-slate-50 p-3">
                                <h3 className="font-semibold text-slate-800">Viewing Request</h3>
                                <RentalViewingDetails booking={selectedOrder} />
                            </section>
                        )}

                        <div className="mb-4 grid gap-3 rounded-lg bg-slate-50 p-3 text-sm sm:grid-cols-2">
                            <div>
                                <h3 className="font-semibold text-slate-800">Delivery Details</h3>
                                <p><span className="text-purple-700 font-medium">Type:</span> {selectedOrder?.deliveryType || "Digital"}</p>
                                {selectedOrder?.pickupLocation && <p><span className="text-purple-700 font-medium">Pickup:</span> {selectedOrder.pickupLocation}</p>}
                                {selectedOrder?.eventLocation && <p><span className="text-purple-700 font-medium">Event location:</span> {selectedOrder.eventLocation}</p>}
                                {selectedOrder?.eventDate && <p><span className="text-purple-700 font-medium">Event date:</span> {new Date(selectedOrder.eventDate).toLocaleString()}</p>}
                            </div>
                            <div>
                                <h3 className="font-semibold text-slate-800">Customer Address</h3>
                                {selectedOrder?.shippingAddress ? (
                                    <p>{[
                                        selectedOrder.shippingAddress.name,
                                        selectedOrder.shippingAddress.street,
                                        selectedOrder.shippingAddress.city,
                                        selectedOrder.shippingAddress.state,
                                        selectedOrder.shippingAddress.zip,
                                        selectedOrder.shippingAddress.country,
                                        selectedOrder.shippingAddress.phone,
                                    ].filter(Boolean).join(", ")}</p>
                                ) : <p className="text-slate-500">No address provided</p>}
                            </div>
                            <div className="sm:col-span-2">
                                <h3 className="font-semibold text-slate-800">Buyer Notes</h3>
                                <p className="whitespace-pre-wrap">{selectedOrder?.buyerNotes || "No additional notes"}</p>
                            </div>
                        </div>

                        <div className="mb-4">
                            <h3 className="font-semibold mb-2 text-slate-800">Purchased Sessions / Assets</h3>
                            <div className="space-y-2">
                                {selectedOrder?.orderItems?.map((item, i) => (
                                    <div key={i} className="flex flex-col gap-2 border border-slate-100 shadow-xs rounded p-3 bg-white">
                                        <div className="flex items-center gap-4">
                                            <Image
                                                src={item?.product?.images?.[0] || "/placeholder-media.png"}
                                                alt={item?.product?.name || "Asset"}
                                                width={56}
                                                height={56}
                                                className="w-14 h-14 object-cover rounded bg-slate-100"
                                            />
                                            <div className="flex-1">
                                                <p className="text-slate-900 font-medium">{item?.product?.name || "Creative Asset"}</p>
                                                <div className="flex gap-2 text-xs mt-1">
                                                    <span className="bg-purple-100 text-purple-800 px-2 py-0.5 rounded capitalize">
                                                        {item?.product?.category ? item.product.category.replace(/_/g, ' ').toLowerCase() : "General Media"}
                                                    </span>
                                                    <span className="bg-slate-100 text-slate-700 px-2 py-0.5 rounded uppercase text-[10px]">
                                                        {item?.product?.type || "DIGITAL_DOWNLOAD"}
                                                    </span>
                                                </div>
                                            </div>
                                            <div className="text-right text-xs">
                                                 <p className="font-semibold text-slate-800">Ksh {item?.price || 0}</p>
                                                <p className="text-gray-500">Qty: {item?.quantity || 1}</p>
                                            </div>
                                        </div>
                                        
                                        {item?.accessKey && (
                                            <div className="mt-2 bg-purple-50 border border-purple-100 p-2 rounded text-xs">
                                                <span className="font-semibold text-purple-900">Digital Access/Stream Key: </span>
                                                <code className="bg-white px-1.5 py-0.5 border rounded text-purple-700 font-mono select-all">{item.accessKey}</code>
                                            </div>
                                        )}
                                    </div>
                                ))}
                            </div>
                        </div>

                        <div className="mb-6 grid grid-cols-2 gap-2 text-xs border-t pt-3">
                            <p><span className="text-gray-500">Payment:</span> {selectedOrder?.paymentMethod || "N/A"}</p>
                            <p><span className="text-gray-500">Payment phone:</span> {selectedOrder?.paymentPhone || selectedOrder?.mpesaPhone || "N/A"}</p>
                            <p><span className="text-gray-500">Settled:</span> {selectedOrder?.isPaid ? "✅ Completed" : "❌ Pending"}</p>
                            <p><span className="text-gray-500">Gross Total:</span> <strong className="text-slate-900">Ksh {selectedOrder?.total || 0}</strong></p>
                            <p>
                                <span className="text-gray-500">Current Status:</span>{' '}
                                <span className="font-semibold capitalize text-purple-700">
                                    {(isAwaitingPayment(selectedOrder) && 'awaiting payment') || (isExpiredOrder(selectedOrder) && 'expired') || selectedOrder?.status?.toLowerCase() || 'pending'}
                                </span>
                            </p>
                            <p className="col-span-2"><span className="text-gray-500">Date Registered:</span> {selectedOrder?.createdAt ? <ClientDate dateString={selectedOrder.createdAt} /> : "No Date"}</p>
                            {selectedOrder?.paymentExpiresAt && (
                                <p className="col-span-2 text-xs text-slate-500">
                                    Expires: {new Date(selectedOrder.paymentExpiresAt).toLocaleString()}
                                </p>
                            )}
                            {isAwaitingPayment(selectedOrder) && (
                                <p className="col-span-2 rounded-xl bg-indigo-50 border border-indigo-100 px-3 py-2 text-indigo-700">
                                    This booking is still awaiting payment. Once MPESA is completed, the order will move forward.
                                </p>
                            )}
                            {isExpiredOrder(selectedOrder) && (
                                <p className="col-span-2 rounded-xl bg-red-50 border border-red-100 px-3 py-2 text-red-700">
                                    This booking has expired and should be reviewed. Expired payment requests will no longer complete.
                                </p>
                            )}
                        </div>

                        {/* Status Management Buttons */}
                        <div className="border-t pt-4 flex flex-wrap gap-2 items-center justify-between">
                            <div className="flex gap-1.5">
                                <button 
                                    data-testid="approve-viewing"
                                    disabled={updatingStatus || selectedOrder?.status === 'CONFIRMED'}
                                    onClick={() => updateOrderStatus(selectedOrder.id, selectedOrder?.status === 'BOOKING_REQUESTED' ? 'VIEWING_SCHEDULED' : 'CONFIRMED')}
                                    className="px-3 py-1.5 bg-yellow-50 hover:bg-yellow-100 text-yellow-700 disabled:opacity-50 font-medium rounded text-xs transition-colors"
                                >
                                    {selectedOrder?.status === 'BOOKING_REQUESTED' ? 'Approve Request' : 'Confirm'}
                                </button>
                                <button 
                                    data-testid="complete-order"
                                    disabled={updatingStatus || selectedOrder?.status === 'COMPLETED'}
                                    onClick={() => updateOrderStatus(selectedOrder.id, 'COMPLETED')}
                                    className="px-3 py-1.5 bg-green-50 hover:bg-green-100 text-green-700 disabled:opacity-50 font-medium rounded text-xs transition-colors"
                                >
                                    Complete
                                </button>
                                {selectedOrder?.status === 'VIEWING_SCHEDULED' && (
                                <button 
                                    data-testid="complete-viewing"
                                    disabled={updatingStatus}
                                    onClick={() => updateOrderStatus(selectedOrder.id, 'VIEWING_COMPLETED')}
                                    className="px-3 py-1.5 bg-purple-50 hover:bg-purple-100 text-purple-700 disabled:opacity-50 font-medium rounded text-xs transition-colors"
                                >
                                    Mark Viewing Done
                                </button>
                                )}
                                <button 
                                    disabled={updatingStatus || selectedOrder?.status === 'CANCELLED'}
                                    onClick={() => updateOrderStatus(selectedOrder.id, selectedOrder?.status === 'BOOKING_REQUESTED' ? 'CANCELLED' : 'CANCELLED')}
                                    className="px-3 py-1.5 bg-red-50 hover:bg-red-100 text-red-700 disabled:opacity-50 font-medium rounded text-xs transition-colors"
                                >
                                    {selectedOrder?.status === 'BOOKING_REQUESTED' ? 'Reject Request' : 'Cancel'}
                                </button>
                            </div>

                            <div className="flex gap-2">
                                <button
                                    onClick={() => window.open(`/api/order/${selectedOrder.id}/invoice`, "_blank")}
                                    className="px-4 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-medium rounded-lg transition-colors text-xs"
                                >
                                    Download Invoice
                                </button>

                                <button 
                                    onClick={closeModal} 
                                    className="px-5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-medium rounded-lg transition-colors text-xs"
                                >
                                    Close Overview
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            )}
        </>
    )
}
