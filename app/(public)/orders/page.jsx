'use client'
import PageTitle from "@/components/PageTitle"
import { useCallback, useEffect, useState } from "react";
import OrderItem from "@/components/OrderItem";
import Loading from "@/components/Loading";
import { ShoppingBagIcon, CalendarDaysIcon, CheckCircle2Icon, LayersIcon, AlertTriangle, TicketIcon, ArrowRightIcon } from "lucide-react";
import clientLogger from '@/lib/clientLogger'
import { useAuth } from '@clerk/nextjs';
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { checkoutDestination, isTicketPurchase } from "@/lib/checkoutDestination";

export default function Orders() {
    const { userId } = useAuth();
    const router = useRouter();
    const searchParams = useSearchParams();
    const [orders, setOrders] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [actionError, setActionError] = useState('');
    const [activeTab, setActiveTab] = useState("all"); // Options: "all", "products", "viewings"
    const [processingOrderId, setProcessingOrderId] = useState(null);

    const fetchOrders = useCallback(async (background = false) => {
        if (!background) setLoading(true)
        setError('')
        try {
            const res = await fetch("/api/user/orders", {
                credentials: "include",
                cache: "no-store",
            })
            const text = await res.text()
            if (!res.ok) {
                let message = 'Unable to load your order history'
                try { message = JSON.parse(text).error || message } catch {}
                throw new Error(message)
            }
            try {
                const data = JSON.parse(text)
                setOrders((data.orders || []).filter((order) => order.userId === userId))
            } catch {
                throw new Error('The order history response was invalid')
            }
        } catch (error) {
            clientLogger.error("Orders fetch error:", error)
            setError(error.message || 'Unable to load your order history')
        } finally {
            if (!background) setLoading(false)
        }
    }, [userId])

    useEffect(() => {
        fetchOrders()
    }, [fetchOrders]);

    useEffect(() => {
        const paymentStatus = searchParams.get("payment");
        const orderIds = searchParams.getAll("orderId");
        const reference = searchParams.get("reference");
        const purchaseOrders = orders.filter((order) => orderIds.includes(order.id) || (reference && order.payheroReference === reference));
        const ticketOrders = purchaseOrders.filter((order) => isTicketPurchase(order.orderItems));
        const hasPendingOrder = orders.some((order) => {
            if (order?.isPaid || !order?.paymentExpiresAt) return false
            return new Date(order.paymentExpiresAt) > new Date()
        })

        if (["pending", "processing", "success"].includes(paymentStatus)) {
            if (ticketOrders.length) {
                router.replace(checkoutDestination(ticketOrders));
                return;
            }

            const poll = setTimeout(() => fetchOrders(true), 3000);
            return () => clearTimeout(poll);
        }

        if (hasPendingOrder) {
            const poll = setTimeout(() => fetchOrders(true), 3000);
            return () => clearTimeout(poll);
        }
    }, [fetchOrders, orders, router, searchParams]);

    const startPayment = async (order) => {
        setProcessingOrderId(order.id)
        setActionError('')
        try {
            const response = await fetch(`/api/orders/${order.id}/pay`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ paymentMethod: order.paymentMethod, phone: order.paymentPhone || order.mpesaPhone }),
            })
            const data = await response.json()
            if (!response.ok) throw new Error(data.error || 'Payment could not be started')
            if (data.redirectUrl) window.location.assign(data.redirectUrl)
            else {
                router.replace(checkoutDestination([order]))
                await fetchOrders(true)
            }
        } catch (paymentError) {
            setActionError(paymentError.message || 'Payment could not be started')
        } finally {
            setProcessingOrderId(null)
        }
    }

    const cancelOrder = async (order) => {
        setProcessingOrderId(order.id)
        setActionError('')
        try {
            const response = await fetch(`/api/orders/${order.id}/cancel`, {
                method: 'DELETE',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ reason: 'Buyer cancelled from order history' }),
            })
            const data = await response.json()
            if (!response.ok) throw new Error(data.error || 'Order cancellation failed')
            await fetchOrders()
        } catch (cancelError) {
            setActionError(cancelError.message || 'Order cancellation failed')
        } finally {
            setProcessingOrderId(null)
        }
    }

    if (loading) return <Loading />

    if (error) return (
        <div className="min-h-[60vh] flex flex-col items-center justify-center text-center gap-3 px-4">
            <h1 className="text-xl sm:text-2xl font-medium text-slate-700">Order history unavailable</h1>
            <p className="text-sm text-slate-500">{error}</p>
            <button onClick={() => fetchOrders()} className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-700">
                Try again
            </button>
        </div>
    )

    const getPrimaryAccessHint = (order) => {
        const orderItems = Array.isArray(order?.orderItems) ? order.orderItems : [];
        const eventItem = orderItems.find((item) => item?.product?.type === 'IN_PERSON_SESSION' || item?.product?.type === 'LIVE_STREAM_EVENT');
        if (eventItem) return 'Event ticket and QR access ready';
        const subscriptionItem = orderItems.find((item) => item?.product?.type === 'SUBSCRIPTION');
        if (subscriptionItem) return 'Subscription access active';
        const digitalItem = orderItems.find((item) => item?.product?.downloadUrl || item?.product?.type === 'DIGITAL_DOWNLOAD');
        if (digitalItem) return 'Digital content unlocked';
        return 'Purchase access available';
    };

    const isAwaitingPayment = (order) => {
        if (!order) return false
        if (order.isPaid) return false
        const expiresAt = order.paymentExpiresAt ? new Date(order.paymentExpiresAt) : null
        return expiresAt && expiresAt > new Date() && ['BOOKING_REQUESTED', 'ORDER_PLACED', 'VIEWING_SCHEDULED', 'VIEWING_COMPLETED'].includes(order.status)
    }

    const isViewingPaymentDue = (order) => {
        if (!order || order.userId !== userId || order.isPaid) return false
        const isRental = order.orderItems?.some((item) => item.product?.category === 'KENYAN_RENTAL_HOUSES')
        return isRental && ['VIEWING_SCHEDULED', 'VIEWING_COMPLETED', 'COMPLETED'].includes(order.status)
    }

    const isExpiredOrder = (order) => {
        if (!order) return false
        const expiresAt = order.paymentExpiresAt ? new Date(order.paymentExpiresAt) : null
        return order.status === 'EXPIRED' || (!order.isPaid && expiresAt && expiresAt < new Date())
    }

    const canCancelOrder = (order) => ['BOOKING_REQUESTED', 'VIEWING_SCHEDULED', 'VIEWING_COMPLETED', 'ORDER_PLACED'].includes(order?.status)

    const getOrderStatusBadge = (order) => {
        if (isAwaitingPayment(order)) return { text: 'Awaiting payment', className: 'bg-indigo-100 text-indigo-700 border border-indigo-200' }
        if (isExpiredOrder(order)) return { text: 'Expired', className: 'bg-red-100 text-red-700 border border-red-200' }
        if (order.status === 'CONFIRMED') return { text: 'Confirmed', className: 'bg-yellow-100 text-yellow-700' }
        if (order.status === 'COMPLETED') return { text: 'Completed', className: 'bg-green-100 text-green-700' }
        if (order.status === 'VIEWING_SCHEDULED') return { text: 'Scheduled', className: 'bg-amber-100 text-amber-800 border border-amber-200' }
        if (order.status === 'VIEWING_COMPLETED') return { text: 'Viewing done', className: 'bg-indigo-100 text-indigo-700' }
        if (order.status === 'CANCELLED') return { text: 'Cancelled', className: 'bg-red-100 text-red-700' }
        return { text: order.status ? order.status.split('_').join(' ').toLowerCase() : 'pending', className: 'bg-slate-100 text-slate-700' }
    }

    // Helper to identify if an entire order contains a rental viewing item
    const isViewingOrder = (order) => {
        return order.items?.some(item => 
            ['BOOKING_REQUESTED', 'VIEWING_SCHEDULED', 'VIEWING_COMPLETED'].includes(item.status) || item.isViewing
        ) || ['BOOKING_REQUESTED', 'VIEWING_SCHEDULED', 'VIEWING_COMPLETED'].includes(order.status);
    };

    // --- DISTINCT SUMMARY METRICS CALCULATION ---
    const totalOrdersCount = orders.length;
    const activeViewingsCount = orders.filter(o => 
        ['BOOKING_REQUESTED', 'VIEWING_SCHEDULED'].includes(o.status) || o.items?.some(i => ['BOOKING_REQUESTED', 'VIEWING_SCHEDULED'].includes(i.status))
    ).length;
    const completedViewingsCount = orders.filter(o => 
        o.status === 'VIEWING_COMPLETED' || o.items?.some(i => i.status === 'VIEWING_COMPLETED')
    ).length;
    const productOrdersCount = totalOrdersCount - orders.filter(isViewingOrder).length;

    // --- TAB FILTER FILTERING ---
    const filteredOrders = orders.filter(order => {
        if (activeTab === "products") return !isViewingOrder(order);
        if (activeTab === "viewings") return isViewingOrder(order);
        return true; // "all"
    });

    const paymentOrders = filteredOrders.filter(order => isAwaitingPayment(order) || isExpiredOrder(order) || isViewingPaymentDue(order));
    const paymentStatus = searchParams.get("payment");
    const paidEventOrders = orders.filter((order) => order.isPaid && Array.isArray(order.orderItems) && order.orderItems.some((item) => ['IN_PERSON_SESSION', 'LIVE_STREAM_EVENT'].includes(item?.product?.type)));
    const latestPaidEventOrder = [...paidEventOrders].sort((a, b) => new Date(b.generatedAt || b.updatedAt || b.createdAt).getTime() - new Date(a.generatedAt || a.updatedAt || a.createdAt).getTime())[0] || null;
    const ticketCount = latestPaidEventOrder ? latestPaidEventOrder.orderItems.reduce((sum, item) => sum + Number(item.quantity || 0), 0) : 0;
    const totalPaid = latestPaidEventOrder ? Number(latestPaidEventOrder.total || 0) : 0;
    const hasPaidEventOrder = paidEventOrders.length > 0;
    const showPaymentSuccessBanner = paymentStatus === 'success' || hasPaidEventOrder;

    return (
        <div className="min-h-[70vh] px-4 sm:px-6">
            {showPaymentSuccessBanner && (
                <div className="mx-auto mt-6 max-w-5xl rounded-2xl border border-emerald-200 bg-emerald-50 p-5 shadow-sm">
                    <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                        <div className="flex items-start gap-3">
                            <div className="rounded-full bg-emerald-100 p-2 text-emerald-700">
                                <CheckCircle2Icon size={22} />
                            </div>
                            <div>
                                <p className="text-xs font-semibold uppercase tracking-[0.2em] text-emerald-700">Payment successful</p>
                                <h2 className="mt-1 text-xl font-semibold text-slate-800">Your ticket is ready.</h2>
                                <div className="mt-2 flex flex-wrap gap-2 text-sm text-slate-600">
                                    <span className="rounded-full bg-white px-2.5 py-1 ring-1 ring-emerald-200">{ticketCount} ticket{ticketCount === 1 ? "" : "s"}</span>
                                    <span className="rounded-full bg-white px-2.5 py-1 ring-1 ring-emerald-200">Total paid: KES {Number(totalPaid || 0).toLocaleString()}</span>
                                </div>
                                <p className="mt-2 text-sm text-slate-600">Your event access has been confirmed. View it in My Access and keep your QR ticket handy at the venue.</p>
                            </div>
                        </div>
                        <div className="flex flex-wrap gap-3">
                            <Link href="/access" className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700">
                                <TicketIcon size={16} />
                                View my ticket
                            </Link>
                            <Link href="/events" className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-100">
                                Explore more
                                <ArrowRightIcon size={16} />
                            </Link>
                        </div>
                    </div>
                </div>
            )}
            {actionError && (
                <div role="alert" className="mx-auto mt-6 flex max-w-5xl items-center justify-between gap-3 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
                    <span>{actionError}</span>
                    <button type="button" onClick={() => setActionError('')} className="font-semibold hover:underline">Dismiss</button>
                </div>
            )}
            {orders.length > 0 ? (
                <div className="my-12 max-w-5xl mx-auto">
                    <PageTitle 
                        heading="My History & Bookings" 
                        text={`Showing your total ${orders.length} activities`} 
                        linkText={'Go to home'} 
                    />
                    <div className="mt-3">
                        <Link href="/disputes" className="text-sm font-medium text-slate-600 hover:text-slate-900 inline-flex items-center gap-2">
                          <AlertTriangle size={16} />
                          View my disputes
                        </Link>
                    </div>

                    {/* ✅ FIXED: DISTINCT SUMMARY CARDS (Lines 46-65) */}
                    <div className="mt-8 grid grid-cols-2 lg:grid-cols-4 gap-4">
                        <div className="bg-white p-4 border border-slate-200 rounded-xl shadow-xs flex items-center gap-3">
                            <div className="p-2 bg-blue-50 rounded-lg text-blue-600"><ShoppingBagIcon size={18} /></div>
                            <div>
                                <p className="text-[11px] text-slate-400 font-bold uppercase tracking-wider">Product Orders</p>
                                <p className="text-xl font-bold text-slate-800">{productOrdersCount}</p>
                            </div>
                        </div>

                        <div className="bg-white p-4 border border-slate-200 rounded-xl shadow-xs flex items-center gap-3">
                            <div className="p-2 bg-amber-50 rounded-lg text-amber-600"><CalendarDaysIcon size={18} /></div>
                            <div>
                                <p className="text-[11px] text-slate-400 font-bold uppercase tracking-wider">Scheduled Viewings</p>
                                <p className="text-xl font-bold text-slate-800">{activeViewingsCount}</p>
                            </div>
                        </div>

                        <div className="bg-white p-4 border border-slate-200 rounded-xl shadow-xs flex items-center gap-3">
                            <div className="p-2 bg-green-50 rounded-lg text-green-600"><CheckCircle2Icon size={18} /></div>
                            <div>
                                <p className="text-[11px] text-slate-400 font-bold uppercase tracking-wider">Completed Viewings</p>
                                <p className="text-xl font-bold text-slate-800">{completedViewingsCount}</p>
                            </div>
                        </div>

                        <div className="bg-white p-4 border border-slate-200 rounded-xl shadow-xs flex items-center gap-3">
                            <div className="p-2 bg-slate-100 rounded-lg text-slate-600"><LayersIcon size={18} /></div>
                            <div>
                                <p className="text-[11px] text-slate-400 font-bold uppercase tracking-wider">Total Actions</p>
                                <p className="text-xl font-bold text-slate-800">{totalOrdersCount}</p>
                            </div>
                        </div>
                    </div>

                    {paymentOrders.length > 0 && (
                        <div className="mt-8 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                            <p className="text-xs font-medium uppercase tracking-[0.2em] text-slate-400">Payment required</p>
                            <h3 className="mt-2 text-lg font-semibold text-slate-800">Complete your booking fee payment</h3>
                            <p className="mt-1 text-sm text-slate-500">Your viewing was marked successful. Pay the fee below to finalize moving into the house.</p>
                            <div className="mt-4 space-y-3">
                                {paymentOrders.map((order) => (
                                    <div key={`payment-${order.id}`} className="flex flex-col gap-3 rounded-lg border border-indigo-100 bg-indigo-50/50 p-4 sm:flex-row sm:items-center sm:justify-between">
                                        <div>
                                            <p className="text-sm font-semibold text-slate-800">Booking #{order.id?.slice(-8).toUpperCase()}</p>
                                            <p className="text-sm text-slate-600">Amount due: <strong>KES {Number(order.total || 0).toLocaleString()}</strong></p>
                                        </div>
                                        <button
                                            type="button"
                                            data-testid="pay-booking-fee"
                                            className="rounded-lg bg-orange-500 px-4 py-2 text-sm font-semibold text-white hover:bg-orange-600 disabled:opacity-50"
                                            disabled={processingOrderId === order.id}
                                            onClick={() => startPayment(order)}
                                        >
                                            {processingOrderId === order.id ? 'Starting payment...' : isExpiredOrder(order) ? 'Retry payment' : 'Pay booking fee'}
                                        </button>
                                    </div>
                                ))}
                            </div>
                        </div>
                    )}

                    {/* ✅ FIXED: DEDICATED TAB SWITCHER NAVIGATION */}
                    <div className="flex border-b border-slate-200 mt-8 mb-6 gap-6">
                        <button 
                            onClick={() => setActiveTab("all")} 
                            className={`pb-3 font-semibold text-xs uppercase tracking-wider transition relative ${activeTab === "all" ? "text-slate-900" : "text-slate-400 hover:text-slate-600"}`}
                        >
                            All History ({totalOrdersCount})
                            {activeTab === "all" && <span className="absolute bottom-0 left-0 right-0 h-0.5 bg-slate-900 rounded-full" />}
                        </button>
                        <button 
                            onClick={() => setActiveTab("products")} 
                            className={`pb-3 font-semibold text-xs uppercase tracking-wider transition relative ${activeTab === "products" ? "text-slate-900" : "text-slate-400 hover:text-slate-600"}`}
                        >
                            Products & Media ({productOrdersCount})
                            {activeTab === "products" && <span className="absolute bottom-0 left-0 right-0 h-0.5 bg-slate-900 rounded-full" />}
                        </button>
                        <button 
                            onClick={() => setActiveTab("viewings")} 
                            className={`pb-3 font-semibold text-xs uppercase tracking-wider transition relative ${activeTab === "viewings" ? "text-slate-900" : "text-slate-400 hover:text-slate-600"}`}
                        >
                            Rental Viewings ({activeViewingsCount + completedViewingsCount})
                            {activeTab === "viewings" && <span className="absolute bottom-0 left-0 right-0 h-0.5 bg-slate-900 rounded-full" />}
                        </button>
                    </div>

                    {/* --- INTEGRATED ORDERS OVERVIEW GRID --- */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                        {filteredOrders.map((order) => (
                            <div key={`summary-${order.id}`} className="flex items-center justify-between p-4 border border-slate-200 rounded-xl bg-white shadow-xs hover:border-slate-300 transition-all">
                                <div>
                                    <div className="flex items-center gap-2">
                                        <p className="text-sm font-semibold text-slate-800">Order #{order.id ? order.id.slice(-8).toUpperCase() : 'N/A'}</p>
                                        {isViewingOrder(order) && (
                                            <span className="text-[9px] bg-indigo-50 text-indigo-600 px-1.5 py-0.5 rounded font-bold tracking-wide uppercase">Rental</span>
                                        )}
                                    </div>
                                    <p className="text-xs font-medium text-gray-500 mt-0.5">Total: Ksh {order.total || 0}</p>
                                    <p className="text-[11px] text-slate-500 mt-1">{getPrimaryAccessHint(order)}</p>
                                </div>
                                
                                <div>
                                    {(() => {
                                        const badge = getOrderStatusBadge(order)
                                        return (
                                            <>
                                                <span data-testid="payment-status" className={`px-2.5 py-1 rounded-full text-[11px] font-bold tracking-wide uppercase ${badge.className}`}>
                                                    {badge.text}
                                                </span>
                                                {(isAwaitingPayment(order) || isViewingPaymentDue(order)) && (
                                                    <p className="mt-2 text-[11px] text-indigo-600/80 max-w-[180px]">Please complete Pesapal payment to finalize this booking.</p>
                                                )}
                                                {isExpiredOrder(order) && (
                                                    <p className="mt-2 text-[11px] text-red-600/80 max-w-[180px]">This booking payment has expired.</p>
                                                )}
                                            </>
                                        )
                                    })()}
                                </div>
                                {(isAwaitingPayment(order) || isExpiredOrder(order) || isViewingPaymentDue(order)) && (
                                    <div className="mt-3 flex flex-wrap justify-end gap-2">
                                        <button
                                            type="button"
                                            data-testid="pay-booking-fee"
                                            disabled={processingOrderId === order.id}
                                            onClick={() => startPayment(order)}
                                            className="rounded-md bg-slate-900 px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-slate-700 disabled:opacity-50"
                                        >
                                            {processingOrderId === order.id ? 'Working...' : isExpiredOrder(order) ? 'Retry payment' : isViewingPaymentDue(order) ? 'Pay booking fee' : 'Pay now'}
                                        </button>
                                        {canCancelOrder(order) && <button
                                            type="button"
                                            disabled={processingOrderId === order.id}
                                            onClick={() => cancelOrder(order)}
                                            className="rounded-md border border-red-200 px-3 py-1.5 text-[11px] font-semibold text-red-600 hover:bg-red-50 disabled:opacity-50"
                                        >
                                            Cancel
                                        </button>}
                                    </div>
                                )}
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
                                {filteredOrders.map((order) => (
                                    <OrderItem order={order} key={order.id} />
                                ))}
                            </tbody>
                        </table>
                    </div>

                    {filteredOrders.length === 0 && (
                        <div className="text-center py-12 text-slate-400 border border-dashed rounded-xl mt-4 bg-slate-50/50">
                            No activities found matching this tab category.
                        </div>
                    )}
                </div>
            ) : (
                <div className="min-h-[60vh] flex flex-col items-center justify-center text-slate-400 gap-2">
                    <h1 className="text-xl sm:text-2xl font-medium text-slate-600">You haven&apos;t ordered any items yet</h1>
                    <p className="text-sm text-slate-400">Your custom booked studio slots, media downloads, and rental viewings will show up right here.</p>
                </div>
            )}
        </div>
    )
}
