'use client'
import { useCallback, useEffect, useState } from "react"
import clientLogger from '@/lib/clientLogger'
import Loading from "@/components/Loading"

function ClientDate({ dateString }) {
    const [mounted, setMounted] = useState(false)
    useEffect(() => { setMounted(true) }, [])
    if (!mounted) return <span className="animate-pulse text-gray-400">...</span>
    return <>{new Date(dateString).toLocaleDateString()}</>
}

function formatAmount(amount, currency = "KES") {
  return `${currency} ${Number(amount).toLocaleString("en-KE", { maximumFractionDigits: 2 })}`
}

const TICKET_PRODUCT_TYPES = ["IN_PERSON_SESSION", "LIVE_STREAM_EVENT"]

function isTicketOrder(order) {
    return order?.kind === "order" &&
        order.orderItems?.some((item) => TICKET_PRODUCT_TYPES.includes(item.product?.type))
}

function isGuestTicketRecoveryOrder(order) {
    return isTicketOrder(order) &&
        order?.guestCheckout &&
        order?.isPaid &&
        order.orderItems.every((item) => TICKET_PRODUCT_TYPES.includes(item.product?.type))
}

function normalizeWhatsAppPhone(phone) {
    const raw = String(phone || "").trim()
    let digits = raw.replace(/\D/g, "")
    if (raw.startsWith("00")) digits = digits.slice(2)
    else if (digits.startsWith("0")) digits = `254${digits.slice(1)}`
    return /^\d{8,15}$/.test(digits) ? digits : null
}

export default function AdminOrdersManagement() {
    const [orders, setOrders] = useState([])
    const [loading, setLoading] = useState(true)
    const [loadingMore, setLoadingMore] = useState(false)
    const [loadError, setLoadError] = useState("")
    const [adminView, setAdminView] = useState("all")
    const [physicalTicketsEnabled, setPhysicalTicketsEnabled] = useState(false)
    const [selectedOrder, setSelectedOrder] = useState(null)
    const [isModalOpen, setIsModalOpen] = useState(false)
    const [updatingStatus, setUpdatingStatus] = useState(false)
    const [sendingRecovery, setSendingRecovery] = useState(false)
    const [recoveryMessage, setRecoveryMessage] = useState("")
    const [recoveryError, setRecoveryError] = useState("")
    const [recoveryLink, setRecoveryLink] = useState("")
    const [whatsAppUrl, setWhatsAppUrl] = useState("")
    const [ticketRecoveryLoadingId, setTicketRecoveryLoadingId] = useState(null)
    const [ticketRecoveryErrors, setTicketRecoveryErrors] = useState({})
    const [nextCursor, setNextCursor] = useState(null)
    const [hasMore, setHasMore] = useState(false)

    const fetchAllOrders = useCallback(async (cursor = null, view = "all") => {
        if (cursor) setLoadingMore(true)
        else setLoading(true)
        setLoadError("")
        try {
            const params = new URLSearchParams({ limit: "50" })
            if (cursor) params.set("cursor", cursor)
            if (view === "ticket-orders") params.set("ticketOnly", "true")
            const endpoint = view === "ticket-records" ? "/api/admin/tickets" : "/api/admin/orders"
            const res = await fetch(`${endpoint}?${params}`, { cache: "no-store" })
            const data = await res.json()
            if (!res.ok) throw new Error(data.error || "Unable to load admin orders.")
            setPhysicalTicketsEnabled(view === "ticket-records" && Boolean(data.physicalTicketsEnabled))
            const newOrders = view === "ticket-records" ? data.tickets || [] : data.orders || []
            setOrders(prev => cursor ? [...prev, ...newOrders] : newOrders)
            setNextCursor(data.nextCursor || null)
            setHasMore(Boolean(data.hasMore && data.nextCursor))
        } catch (error) {
            clientLogger.error("Failed to load global admin orders:", error)
            setLoadError(error.message || "Unable to load admin orders.")
        } finally {
            setLoading(false)
            setLoadingMore(false)
        }
    }, [])

    const loadMore = async () => {
        if (!nextCursor || loading || loadingMore) return
        await fetchAllOrders(nextCursor, adminView)
    }

    const openOrderDetails = (order) => {
        setSelectedOrder(order)
        setRecoveryMessage("")
        setRecoveryError("")
        setRecoveryLink("")
        setWhatsAppUrl("")
        setIsModalOpen(true)
    }

    const handleUpdateStatus = async (orderId, status) => {
        setUpdatingStatus(true)
        try {
            const res = await fetch("/api/admin/orders", {
                method: "PATCH",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ orderId, status })
            })
            if (res.ok) {
                setOrders(prev => prev.map(o => o.id === orderId ? { ...o, status } : o))
                setSelectedOrder(prev => prev?.id === orderId ? { ...prev, status } : prev)
            }
        } catch (error) {
            clientLogger.error("Failed to alter order status:", error)
        } finally {
            setUpdatingStatus(false)
        }
    }

    const handleSendRecovery = async (event) => {
        event.preventDefault()
        if (!selectedOrder) return
        setSendingRecovery(true)
        setRecoveryMessage("")
        setRecoveryError("")
        setRecoveryLink("")
        setWhatsAppUrl("")
        const checkoutPhone = normalizeWhatsAppPhone(selectedOrder.guestCheckout?.phone)
        if (!checkoutPhone) {
            setRecoveryError("The checkout phone number is missing or invalid.")
            return
        }
        const whatsAppWindow = window.open("about:blank", "_blank")
        try {
            const response = await fetch("/api/admin/orders/ticket-recovery", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ orderId: selectedOrder.id }),
            })
            const payload = await response.json()
            if (!response.ok) throw new Error(payload.error || "Unable to generate the ticket recovery link.")
            const recipientPhone = normalizeWhatsAppPhone(payload.phone)
            if (!recipientPhone) throw new Error("The checkout phone number is missing or invalid.")
            const body = [
                `Hello${selectedOrder.guestCheckout?.name ? ` ${selectedOrder.guestCheckout.name}` : ""},`,
                "",
                "Use this private link to retrieve your ticket:",
                payload.accessUrl,
                "",
                "Please keep this link private.",
            ].join("\n")
            const messageUrl = new URL(`https://wa.me/${recipientPhone}`)
            messageUrl.searchParams.set("text", body)
            setRecoveryLink(payload.accessUrl)
            setWhatsAppUrl(messageUrl.toString())
            setRecoveryMessage(payload.message)
            if (whatsAppWindow) whatsAppWindow.location.href = messageUrl.toString()
        } catch (error) {
            if (whatsAppWindow) whatsAppWindow.close()
            setRecoveryError(error.message)
        } finally {
            setSendingRecovery(false)
        }
    }

    const handleTicketWhatsAppRecovery = async (ticket) => {
        const order = ticket.order
        if (!order?.id) return
        const checkoutPhone = normalizeWhatsAppPhone(order.guestCheckout?.phone)
        if (!checkoutPhone) {
            setTicketRecoveryErrors((current) => ({ ...current, [ticket.id]: "No valid checkout phone is available." }))
            return
        }

        const whatsAppWindow = window.open("about:blank", "_blank")
        setTicketRecoveryLoadingId(ticket.id)
        setTicketRecoveryErrors((current) => ({ ...current, [ticket.id]: "" }))
        try {
            const response = await fetch("/api/admin/orders/ticket-recovery", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ orderId: order.id }),
            })
            const payload = await response.json()
            if (!response.ok) throw new Error(payload.error || "Unable to generate the ticket recovery link.")
            const recipientPhone = normalizeWhatsAppPhone(payload.phone)
            if (!recipientPhone) throw new Error("No valid checkout phone is available.")
            const body = [
                `Hello${order.guestCheckout?.name ? ` ${order.guestCheckout.name}` : ""},`,
                "",
                `Here is the recovery link for your ${ticket.event?.title || "event"} ticket:`,
                payload.accessUrl,
                "",
                "Please keep this link private.",
            ].join("\n")
            const messageUrl = new URL(`https://wa.me/${recipientPhone}`)
            messageUrl.searchParams.set("text", body)
            if (whatsAppWindow) whatsAppWindow.location.href = messageUrl.toString()
            else window.open(messageUrl.toString(), "_blank", "noopener,noreferrer")
        } catch (error) {
            if (whatsAppWindow) whatsAppWindow.close()
            setTicketRecoveryErrors((current) => ({ ...current, [ticket.id]: error.message }))
        } finally {
            setTicketRecoveryLoadingId(null)
        }
    }

    useEffect(() => {
        fetchAllOrders()
    }, [fetchAllOrders])

    if (loading) return <Loading />

    return (
        <div className="p-6 max-w-6xl mx-auto">
            <h1 className="text-2xl font-semibold text-slate-800 mb-6">
                {adminView === "ticket-records" ? "Ticket Records" : "Global Order Fulfillment"}
            </h1>

            <div className="mb-5 flex flex-wrap items-center gap-2">
                <button
                    type="button"
                    aria-pressed={adminView === "all"}
                    onClick={() => {
                        setAdminView("all")
                        fetchAllOrders(null, "all")
                    }}
                    className={`rounded-lg px-4 py-2 text-sm font-semibold ${
                        adminView === "all" ? "bg-slate-800 text-white" : "border border-slate-300 bg-white text-slate-700"
                    }`}
                >
                    All records
                </button>
                <button
                    type="button"
                    aria-pressed={adminView === "ticket-orders"}
                    onClick={() => {
                        setAdminView("ticket-orders")
                        fetchAllOrders(null, "ticket-orders")
                    }}
                    className={`rounded-lg px-4 py-2 text-sm font-semibold ${
                        adminView === "ticket-orders" ? "bg-blue-700 text-white" : "border border-slate-300 bg-white text-slate-700"
                    }`}
                >
                    Ticket orders
                </button>
                <button
                    type="button"
                    aria-pressed={adminView === "ticket-records"}
                    onClick={() => {
                        setAdminView("ticket-records")
                        fetchAllOrders(null, "ticket-records")
                    }}
                    className={`rounded-lg px-4 py-2 text-sm font-semibold ${
                        adminView === "ticket-records" ? "bg-blue-700 text-white" : "border border-slate-300 bg-white text-slate-700"
                    }`}
                >
                    Ticket records
                </button>
            </div>

            {loadError && (
                <p role="alert" className="mb-4 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">{loadError}</p>
            )}

            {orders.length === 0 && !loadError ? (
                <div className="bg-white rounded-lg p-6 text-center border border-dashed">
                    <p className="text-gray-500">
                        {adminView === "ticket-records" ? "No ticket records found." : "No buyer orders recorded on the platform yet."}
                    </p>
                </div>
            ) : orders.length > 0 && (
                <div className="overflow-x-auto bg-white rounded-lg shadow border border-gray-200">
                    <table className="w-full text-sm text-left text-gray-600">
                        {adminView === "ticket-records" ? (
                            <>
                                <thead className="bg-gray-50 text-gray-700 text-xs uppercase tracking-wider border-b">
                                    <tr>
                                        <th className="px-4 py-4">Ticket Code</th>
                                        <th className="px-4 py-4">Event</th>
                                        <th className="px-4 py-4">Attendee</th>
                                        <th className="px-4 py-4">Tier</th>
                                        <th className="px-4 py-4">Price</th>
                                        <th className="px-4 py-4">Status</th>
                                        {physicalTicketsEnabled && <th className="px-4 py-4">Payment</th>}
                                        {physicalTicketsEnabled && <th className="px-4 py-4">Batch</th>}
                                        <th className="px-4 py-4">Created</th>
                                        <th className="px-4 py-4">Order</th>
                                        <th className="px-4 py-4">Recovery</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-gray-100">
                                    {orders.map((ticket) => (
                                        <tr key={ticket.id}>
                                            <td className="px-4 py-4 font-mono text-xs font-semibold text-purple-700">{physicalTicketsEnabled ? ticket.shortCode || ticket.ticketCode : ticket.ticketCode}</td>
                                            <td className="px-4 py-4">
                                                <div className="font-medium text-slate-800">{ticket.event?.title || "Event unavailable"}</div>
                                                <div className="text-xs text-gray-500">{ticket.event?.startsAt ? <ClientDate dateString={ticket.event.startsAt} /> : "Date unavailable"}</div>
                                            </td>
                                            <td className="px-4 py-4">
                                                <div className="font-medium text-slate-800">{ticket.attendeeName || ticket.order?.guestCheckout?.name || "N/A"}</div>
                                                <div className="text-xs text-gray-500">{ticket.attendeeEmail || ticket.order?.guestCheckout?.email || "No email recorded"}</div>
                                            </td>
                                            <td className="px-4 py-4">{ticket.tier?.name || "Standard"}</td>
                                            <td className="px-4 py-4 font-medium">{formatAmount(physicalTicketsEnabled && ticket.paymentStatus != null && ticket.physicalBatch?.tierPriceKes != null ? ticket.physicalBatch.tierPriceKes : ticket.price)}</td>
                                            <td className="px-4 py-4">{ticket.status}</td>
                                            {physicalTicketsEnabled && <td className="px-4 py-4">{ticket.paymentStatus == null ? "LEGACY" : ticket.paymentMethod ? `${ticket.paymentStatus} · ${ticket.paymentMethod}` : ticket.paymentStatus}</td>}
                                            {physicalTicketsEnabled && <td className="px-4 py-4">{ticket.physicalBatch?.batchNumber ?? "—"}</td>}
                                            <td className="px-4 py-4 whitespace-nowrap">{ticket.createdAt ? <ClientDate dateString={ticket.createdAt} /> : "N/A"}</td>
                                            <td className="px-4 py-4 font-mono text-xs">{ticket.order?.id ? `#${ticket.order.id.slice(-8)}` : "Not linked"}</td>
                                            <td className="px-4 py-4">
                                                {ticket.order?.isPaid && ticket.order?.guestCheckout ? (
                                                    <div className="min-w-36">
                                                        <button
                                                            type="button"
                                                            onClick={() => handleTicketWhatsAppRecovery(ticket)}
                                                            disabled={ticketRecoveryLoadingId === ticket.id}
                                                            className="rounded bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-60"
                                                        >
                                                            {ticketRecoveryLoadingId === ticket.id ? "Preparing..." : "WhatsApp recovery"}
                                                        </button>
                                                        {ticketRecoveryErrors[ticket.id] && (
                                                            <p role="alert" className="mt-1 text-xs text-red-700">{ticketRecoveryErrors[ticket.id]}</p>
                                                        )}
                                                    </div>
                                                ) : (
                                                    <span className="text-xs text-gray-500">Unavailable</span>
                                                )}
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </>
                        ) : (
                            <>
                            <thead className="bg-gray-50 text-gray-700 text-xs uppercase tracking-wider border-b">
                                <tr>
                                    <th className="px-6 py-4">Order ID</th>
                                    <th className="px-4 py-4">Type</th>
                                    <th className="px-4 py-4">Buyer Info</th>
                                    <th className="px-4 py-4">Total Price</th>
                                    <th className="px-4 py-4">Fulfillment Status</th>
                                    <th className="px-6 py-4">Date Placed</th>
                                    <th className="px-4 py-4">Action</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-gray-100">
                            {orders.map((order, index) => (
                                <tr
                                    key={`${order?.kind || "order"}:${order?.id || index}`}
                                    className="hover:bg-slate-50/80 transition-colors cursor-pointer"
                                    onClick={() => openOrderDetails(order)}
                                >
                                    <td className="px-6 py-4 font-mono text-xs text-purple-600 font-semibold">
                                        #{order?.id?.slice(-8) || index + 1}
                                    </td>
                                    <td className="px-4 py-4">
                                        {isTicketOrder(order)
                                            ? <span className="rounded-full bg-blue-100 px-2.5 py-1 text-xs font-semibold text-blue-700">Ticket order</span>
                                            : <span className="text-xs text-gray-500">{order?.kind === "service_booking" ? "Service booking" : "Marketplace order"}</span>}
                                    </td>
                                    <td className="px-4 py-4">
                                        <div className="font-medium text-slate-800">{order?.user?.name || "Guest Buyer"}</div>
                                        <div className="text-xs text-gray-400">{order?.user?.email || order?.guestCheckout?.email}</div>
                                    </td>
                                    <td className="px-4 py-4 font-semibold text-slate-900">
                                        {order?.kind === "service_booking" ? formatAmount(order?.total) : `Ksh ${order?.total || 0}`}
                                    </td>
                                    <td className="px-4 py-4">
                                        <span className={`px-2.5 py-1 rounded-full text-xs font-semibold uppercase tracking-wide ${
                                            order?.status === 'DELIVERED' || order?.status === 'COMPLETED' ? 'bg-green-100 text-green-700' :
                                            order?.status === 'CANCELLED' ? 'bg-red-100 text-red-700' :
                                            order?.status === 'VIEWING_SCHEDULED' ? 'bg-blue-100 text-blue-700' :
                                            order?.status === 'VIEWING_COMPLETED' ? 'bg-purple-100 text-purple-700' :
                                            order?.status === 'CONFIRMED' ? 'bg-yellow-100 text-yellow-700' :
                                            'bg-amber-100 text-amber-700'
                                        }`}>
                                            {order?.status || "PENDING"}
                                        </span>
                                    </td>
                                    <td className="px-6 py-4 text-gray-500 whitespace-nowrap">
                                        {order?.createdAt ? <ClientDate dateString={order.createdAt} /> : "N/A"}
                                    </td>
                                    <td className="px-4 py-4 whitespace-nowrap">
                                        <button
                                            type="button"
                                            onClick={(event) => {
                                                event.stopPropagation()
                                                openOrderDetails(order)
                                            }}
                                            className={`rounded px-3 py-1.5 text-xs font-semibold ${
                                                isTicketOrder(order) && order.guestCheckout && order.isPaid
                                                    ? "bg-blue-700 text-white hover:bg-blue-800"
                                                    : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                                            }`}
                                        >
                                            {isTicketOrder(order) && order.guestCheckout && order.isPaid ? "Recover ticket" : "View details"}
                                        </button>
                                    </td>
                                </tr>
                            ))}
                            </tbody>
                            </>
                        )}
                    </table>
                </div>
            )}

            {hasMore && (
                <div className="mt-5 flex justify-center">
                    <button
                        type="button"
                        onClick={loadMore}
                        disabled={loadingMore}
                        className="rounded-lg border border-slate-300 bg-white px-5 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60"
                    >
                        {loadingMore ? "Loading more orders..." : "Load more orders"}
                    </button>
                </div>
            )}

            {/* Admin Management Modal */}
            {isModalOpen && selectedOrder && (
                <div onClick={() => setIsModalOpen(false)} className="fixed inset-0 flex items-center justify-center bg-black/50 text-slate-700 text-sm backdrop-blur-xs z-50 p-4">
                    <div onClick={e => e.stopPropagation()} className="bg-white rounded-lg shadow-xl max-w-2xl w-full p-6 relative max-h-[90vh] overflow-y-auto">
                        <h2 className="text-xl font-bold text-slate-900 mb-4">
                            {selectedOrder.kind === "service_booking" ? "Service Booking" : "Fulfillment Update Manager"}
                        </h2>

                        <div className="grid grid-cols-2 gap-4 mb-4 bg-slate-50 p-4 rounded-lg border">
                            <div>
                                <h3 className="font-semibold text-xs uppercase tracking-wider text-gray-400 mb-1">Customer</h3>
                                <p className="font-medium text-slate-800">{selectedOrder?.user?.name || "N/A"}</p>
                                <p className="text-xs text-gray-500">{selectedOrder?.user?.email || selectedOrder?.guestCheckout?.email}</p>
                            </div>
                            <div>
                                <h3 className="font-semibold text-xs uppercase tracking-wider text-gray-400 mb-1">Financial Overview</h3>
                                <p className="font-bold text-slate-900 text-base">{formatAmount(selectedOrder?.total)}</p>
                                <p className="text-xs text-gray-500">Method: {selectedOrder?.paymentMethod || "PAYHERO"}</p>
                            </div>
                        </div>

                        {isGuestTicketRecoveryOrder(selectedOrder) && (
                            <form onSubmit={handleSendRecovery} className="mb-6 rounded-lg border border-blue-200 bg-blue-50 p-4">
                                <h3 className="font-semibold text-sm text-slate-900">Send guest ticket recovery link</h3>
                                <p className="mt-1 text-xs text-slate-600">Generate the private link and open a WhatsApp message to the number used at checkout. Review it and press Send yourself. Generating a new link replaces any previous private link for this checkout.</p>
                                <div className="mt-3 flex flex-col gap-2 sm:flex-row">
                                    <p className="min-w-0 flex-1 rounded border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700">
                                        Checkout WhatsApp number: {selectedOrder.guestCheckout.phone || "Not recorded"}
                                    </p>
                                    <button
                                        type="submit"
                                        disabled={sendingRecovery}
                                        className="rounded bg-blue-700 px-4 py-2 text-sm font-semibold text-white disabled:opacity-60"
                                    >
                                        {sendingRecovery ? "Preparing WhatsApp..." : "Open WhatsApp"}
                                    </button>
                                </div>
                                {recoveryMessage && <p role="status" className="mt-2 text-sm text-emerald-700">{recoveryMessage}</p>}
                                {recoveryError && <p role="alert" className="mt-2 text-sm text-red-700">{recoveryError}</p>}
                                {recoveryLink && (
                                    <div className="mt-3 space-y-2">
                                        <label className="block text-xs font-medium text-slate-700" htmlFor="generated-recovery-link">Generated recovery link</label>
                                        <input
                                            id="generated-recovery-link"
                                            readOnly
                                            value={recoveryLink}
                                            onFocus={(event) => event.target.select()}
                                            className="w-full rounded border border-slate-300 bg-white px-3 py-2 text-xs text-slate-700"
                                        />
                                        <a
                                            href={whatsAppUrl}
                                            target="_blank"
                                            rel="noreferrer"
                                            className="inline-flex rounded bg-blue-700 px-4 py-2 text-sm font-semibold text-white"
                                        >
                                            Open WhatsApp message
                                        </a>
                                    </div>
                                )}
                            </form>
                        )}
                        {isTicketOrder(selectedOrder) && selectedOrder.isPaid && !selectedOrder.guestCheckout && (
                            <p className="mb-6 rounded-lg border border-slate-200 bg-slate-50 p-4 text-sm text-slate-600">
                                This ticket order is linked to a buyer account. Guest ticket recovery email is only available for guest checkouts.
                            </p>
                        )}
                        {isTicketOrder(selectedOrder) && selectedOrder.isPaid && selectedOrder.guestCheckout && !isGuestTicketRecoveryOrder(selectedOrder) && (
                            <p className="mb-6 rounded-lg border border-slate-200 bg-slate-50 p-4 text-sm text-slate-600">
                                This order includes non-ticket items, so it cannot use guest ticket recovery. Contact support to help the buyer retrieve the ticket.
                            </p>
                        )}

                        {selectedOrder.kind === "service_booking" ? (
                            <div className="mb-6">
                                <h3 className="font-semibold text-sm text-slate-800 mb-2">Payments</h3>
                                <div className="space-y-2">
                                    {selectedOrder?.payments?.map((payment, i) => (
                                        <div key={i} className="flex items-center gap-4 border border-slate-100 rounded p-3 bg-white shadow-xs">
                                            <div className="flex-1">
                                                <p className="text-slate-900 font-medium">{payment?.type} · {payment?.status}</p>
                                                <p className="text-xs text-purple-600">Ref: {payment?.payheroReference || payment?.providerReference || "N/A"}</p>
                                            </div>
                                            <div className="text-right text-xs">
                                                <p className="font-semibold text-slate-800">{formatAmount(payment?.amount)}</p>
                                                <p className="text-gray-400">Paid: {payment?.paidAt ? new Date(payment.paidAt).toLocaleDateString() : "N/A"}</p>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        ) : (
                            <>
                        <div className="mb-6">
                            <h3 className="font-semibold text-sm text-slate-800 mb-2">Items Breakdown</h3>
                            <div className="space-y-2">
                                {selectedOrder?.orderItems?.map((item, i) => (
                                    <div key={i} className="flex items-center gap-4 border border-slate-100 rounded p-3 bg-white shadow-xs">
                                        <div className="flex-1">
                                            <p className="text-slate-900 font-medium">{item?.product?.name || "Asset Item"}</p>
                                            <p className="text-xs text-purple-600">Fulfillment Store ID: {item?.product?.storeId || "Global"}</p>
                                        </div>
                                        <div className="text-right text-xs">
                                            <p className="font-semibold text-slate-800">Ksh {item?.price || 0}</p>
                                            <p className="text-gray-400">Qty: {item?.quantity || 1}</p>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </div>

                        {/* Order Operations Control Panel */}
                        <div className="border-t pt-4 flex flex-col sm:flex-row gap-4 items-center justify-between">
                            <div className="w-full sm:w-auto">
                                <span className="block text-xs font-semibold text-gray-400 uppercase mb-2">Set Live Status</span>
                                <div className="flex flex-wrap gap-2">
                                    <button 
                                        disabled={updatingStatus || selectedOrder?.status === 'ORDER_PLACED'}
                                        onClick={() => handleUpdateStatus(selectedOrder.id, 'ORDER_PLACED')}
                                        className="px-3 py-2 bg-amber-50 hover:bg-amber-100 text-amber-700 border border-amber-200 disabled:opacity-40 font-semibold rounded text-xs transition-colors"
                                    >
                                        Mark Order Placed
                                    </button>
                                    <button 
                                        disabled={updatingStatus || selectedOrder?.status === 'VIEWING_SCHEDULED'}
                                        onClick={() => handleUpdateStatus(selectedOrder.id, 'VIEWING_SCHEDULED')}
                                        className="px-3 py-2 bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 disabled:opacity-40 font-semibold rounded text-xs transition-colors"
                                    >
                                        Schedule Viewing
                                    </button>
                                    <button 
                                        disabled={updatingStatus || selectedOrder?.status === 'VIEWING_COMPLETED'}
                                        onClick={() => handleUpdateStatus(selectedOrder.id, 'VIEWING_COMPLETED')}
                                        className="px-3 py-2 bg-purple-50 hover:bg-purple-100 text-purple-700 border border-purple-200 disabled:opacity-40 font-semibold rounded text-xs transition-colors"
                                    >
                                        Mark Viewing Done
                                    </button>
                                    <button 
                                        disabled={updatingStatus || selectedOrder?.status === 'DELIVERED'}
                                        onClick={() => handleUpdateStatus(selectedOrder.id, 'DELIVERED')}
                                        className="px-3 py-2 bg-green-50 hover:bg-green-100 text-green-700 border border-green-200 disabled:opacity-40 font-semibold rounded text-xs transition-colors"
                                    >
                                        Mark Delivered
                                    </button>
                                    <button 
                                        disabled={updatingStatus || selectedOrder?.status === 'CANCELLED'}
                                        onClick={() => handleUpdateStatus(selectedOrder.id, 'CANCELLED')}
                                        className="px-3 py-2 bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 disabled:opacity-40 font-semibold rounded text-xs transition-colors"
                                    >
                                        Cancel Order
                                    </button>
                                </div>
                            </div>

                            <div className="flex gap-2 items-center">
                                <button
                                    onClick={() => window.open(`/api/order/${selectedOrder.id}/invoice`, "_blank")}
                                    className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-medium rounded-lg transition-colors text-xs"
                                >
                                    Download Invoice
                                </button>

                                <button 
                                    onClick={() => setIsModalOpen(false)} 
                                    className="px-6 py-2 bg-slate-800 hover:bg-slate-900 text-white font-medium rounded-lg transition-colors text-xs self-end"
                                >
                                    Close Details
                                </button>
                            </div>
                        </div>
                            </>
                        )}
                    </div>
                </div>
            )}
        </div>
    )
}