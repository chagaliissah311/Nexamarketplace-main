'use client'
import Image from "next/image";
import { DotIcon, DownloadIcon } from "lucide-react";
import { useSelector } from "react-redux";
import Rating from "./Rating";
import { useState } from "react";
import RatingModal from "./RatingModal";
import { getLocalFallback } from "@/lib/imageOptimizer";

const OrderItem = ({ order, highlighted = false, onCancel, cancelling = false, canCancel = false }) => {
    const currency = process.env.NEXT_PUBLIC_CURRENCY_SYMBOL || 'Ksh ';
    const [ratingModal, setRatingModal] = useState(null);
    const { ratings } = useSelector(state => state.rating);
    const isRentalOrder = order?.orderItems?.some((item) => item.product?.category === 'KENYAN_RENTAL_HOUSES');

    // Dynamic clean helper to display status text symmetrically for the buyer
    const getStatusDisplay = (status) => {
        const normalized = status?.toUpperCase() || 'PENDING';
        if (normalized === 'COMPLETED' || normalized === 'DELIVERED') return 'Delivered';
        if (normalized === 'CONFIRMED') return 'Confirmed';
        if (normalized === 'BOOKING_REQUESTED') return 'Viewing request pending';
        if (normalized === 'CANCELLED') return 'Cancelled';
        if (normalized === 'VIEWING_SCHEDULED') return 'Viewing scheduled';
        if (normalized === 'VIEWING_COMPLETED') return 'Viewing completed';
        return normalized.split('_').join(' ').toLowerCase();
    };

    const getStatusStyle = (status) => {
        const normalized = status?.toUpperCase() || 'PENDING';
        if (normalized === 'COMPLETED' || normalized === 'DELIVERED') return 'text-green-500 bg-green-100';
        if (normalized === 'CONFIRMED') return 'text-yellow-500 bg-yellow-100';
        if (normalized === 'BOOKING_REQUESTED') return 'text-indigo-500 bg-indigo-100';
        if (normalized === 'CANCELLED') return 'text-red-500 bg-red-100';
        if (normalized === 'VIEWING_SCHEDULED') return 'text-blue-500 bg-blue-100';
        if (normalized === 'VIEWING_COMPLETED') return 'text-purple-500 bg-purple-100';
        return 'text-slate-500 bg-slate-100';
    };

    const isAwaitingPayment = (order) => {
        if (!order) return false
        if (order.isPaid) return false
        const expiresAt = order.paymentExpiresAt ? new Date(order.paymentExpiresAt) : null
        return expiresAt && expiresAt > new Date() && ['BOOKING_REQUESTED', 'ORDER_PLACED', 'VIEWING_SCHEDULED', 'VIEWING_COMPLETED'].includes(order.status)
    }

    const isExpiredOrder = (order) => {
        if (!order) return false
        const expiresAt = order.paymentExpiresAt ? new Date(order.paymentExpiresAt) : null
        return order.status === 'EXPIRED' || (!order.isPaid && expiresAt && expiresAt < new Date())
    }

    return (
        <>
            <tr className={`text-sm align-top border-b border-slate-100 last:border-0 ${highlighted ? "bg-emerald-50/60" : ""}`}>
                {/* 1. Product Details & Ratings Column */}
                <td className="px-5 py-5 text-left">
                    <div className="flex flex-col gap-6">
                        {order?.orderItems?.map((item, index) => (
                            <div key={index} className="flex items-start gap-4">
                                <div className="w-16 h-16 bg-slate-100 flex items-center justify-center rounded-md shrink-0 border overflow-hidden">
                                    <Image
                                        className="h-full w-full object-cover"
                                        src={
                                            typeof item?.product?.images?.[0] === 'string' ? item?.product?.images?.[0] :
                                            item?.product?.images?.[0]?.src ||
                                            "/placeholder-media.png"
                                        }
                                        alt={item?.product?.name || "product_img"}
                                        width={64}
                                        height={64}
                                        onError={(e) => {
                                            e.currentTarget.src = getLocalFallback(e.currentTarget.src) || '/placeholder-media.png'
                                        }}
                                    />
                                </div>
                                <div className="flex flex-col text-sm">
                                    <p className="font-semibold text-slate-800 text-base leading-tight mb-0.5">
                                        {item.product?.name || "Product"}
                                    </p>
                                    <p className="text-slate-500 font-medium">
                                        {currency}{item.price || 0} <span className="text-xs text-slate-400">Qty: {item.quantity || 1}</span>
                                    </p>
                                    <p className="text-xs text-slate-400 mt-1">
                                        Ordered: {order.createdAt ? new Date(order.createdAt).toDateString() : "N/A"}
                                    </p>
                                    {item.product?.type === 'IN_PERSON_SESSION' || item.product?.type === 'LIVE_STREAM_EVENT' ? (
                                        <p className="text-[11px] text-amber-600 mt-1">Event ticket + access created</p>
                                    ) : item.product?.type === 'SUBSCRIPTION' ? (
                                        <p className="text-[11px] text-emerald-600 mt-1">Subscription access activated</p>
                                    ) : item.product?.downloadUrl ? (
                                        <div className="mt-2 flex flex-wrap items-center gap-2">
                                            <p className="text-[11px] text-blue-600">Digital access available</p>
                                            {order.isPaid && (
                                                <a
                                                    href={`/api/orders/${order.id}/download`}
                                                    target="_blank"
                                                    rel="noreferrer"
                                                    download
                                                    className="inline-flex items-center gap-1 rounded bg-blue-50 px-2 py-1 text-[11px] font-semibold text-blue-700 hover:bg-blue-100"
                                                >
                                                    <DownloadIcon size={12} /> Download PDF
                                                </a>
                                            )}
                                        </div>
                                    ) : null}
                                    
                                    {/* Ratings Engine Section */}
                                    <div className="mt-2">
                                        {ratings?.find(rating => order.id === rating.orderId && (item.product?.id || item.productId) === rating.productId) ? (
                                            <Rating value={ratings.find(rating => order.id === rating.orderId && (item.product?.id || item.productId) === rating.productId).rating} />
                                        ) : (
                                            <button 
                                                onClick={() => setRatingModal({ orderId: order.id, productId: item.product?.id || item.productId })} 
                                                className={`text-xs font-semibold text-green-600 bg-green-50 px-2 py-1 rounded hover:bg-green-100 transition ${
                                                    (order.status === "COMPLETED" || order.status === "DELIVERED") ? "inline-block" : 'hidden'
                                                }`}
                                            >
                                                Rate Product
                                            </button>
                                        )}
                                    </div>
                                    {ratingModal && <RatingModal ratingModal={ratingModal} setRatingModal={setRatingModal} />}
                                </div>
                            </div>
                        ))}
                    </div>
                </td>

                {/* 2. Desktop Total Column */}
                <td className="px-5 py-5 text-center font-semibold text-slate-900 max-md:hidden">
                    {currency}{order.total || 0}
                </td>

                {/* 3. Desktop Fulfillment Type Column */}
                <td className="px-5 py-5 text-left text-sm max-md:hidden">
                    <div className="space-y-1">
                    {isRentalOrder ? (
                        <>
                            <p className="font-semibold text-emerald-700">Rental viewing</p>
                            <p className="text-xs text-gray-500">Landlord approval and viewing schedule</p>
                        </>
                    ) : order.deliveryType === 'in_person' ? (
                        <>
                            <p className="font-semibold text-purple-700">In-Person Pickup</p>
                            <p className="text-xs text-gray-500">{order.pickupLocation || 'Location pending'}</p>
                        </>
                    ) : order.deliveryType === 'event' ? (
                        <>
                            <p className="font-semibold text-purple-700">Event Attendance</p>
                            <p className="text-xs text-gray-500">{order.eventLocation || 'Venue pending'}</p>
                            {order.eventDate && <p className="text-[11px] text-gray-400">{new Date(order.eventDate).toLocaleString()}</p>}
                        </>
                    ) : order.deliveryType === 'subscription' ? (
                        <>
                            <p className="font-semibold text-purple-700">Subscription</p>
                            <p className="text-xs text-gray-500">Access granted immediately</p>
                        </>
                    ) : (
                        <>
                            <p className="font-semibold text-purple-700">Digital Access Only</p>
                            <p className="text-xs text-gray-500">Instant Download / Stream Link</p>
                        </>
                    )}
                    </div>
                </td>

                {/* 4. Desktop Real-time Status Badge Column */}
                <td className="px-5 py-5 text-left max-md:hidden">
                    <div className="flex flex-col items-start gap-2">
                        <div className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-semibold uppercase tracking-wider ${
                            isAwaitingPayment(order) ? 'text-indigo-700 bg-indigo-100 border border-indigo-200' :
                            isExpiredOrder(order) ? 'text-red-700 bg-red-100 border border-red-200' : getStatusStyle(order.status)
                        }`}>
                            <DotIcon size={12} className="scale-250" />
                            {isAwaitingPayment(order) ? 'Awaiting payment' : isExpiredOrder(order) ? 'Expired' : getStatusDisplay(order.status)}
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                            <button
                                onClick={() => window.open(`/api/order/${order.id}/invoice`, "_blank")}
                                className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-3 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-200"
                                title="Download Invoice"
                            >
                                <DownloadIcon size={13} />
                                Invoice
                            </button>
                            {canCancel && (
                                <button
                                    type="button"
                                    disabled={cancelling}
                                    onClick={() => onCancel?.(order)}
                                    className="inline-flex items-center rounded-lg border border-rose-200 px-3 py-1.5 text-xs font-semibold text-rose-700 transition-colors hover:bg-rose-50 disabled:opacity-50"
                                >
                                    {cancelling ? "Cancelling…" : "Cancel"}
                                </button>
                            )}
                        </div>
                    </div>
                </td>
            </tr>

            {/* --- MOBILE RESPONSIVE ADAPTATION OVERLAY VIEW --- */}
            <tr className={`md:hidden border-b border-slate-200 ${highlighted ? "bg-emerald-50/60" : ""}`}>
                <td colSpan={2} className="px-4 pb-5 pt-1 bg-slate-50/50 rounded-b-lg space-y-3">
                    {/* Price and Status shown directly on mobile */}
                    <div className="flex items-center justify-between border-b pb-2 border-slate-200/60">
                        <span className="text-xs text-slate-500">
                            Total Paid: <strong className="text-slate-800 text-sm">{currency}{order.total || 0}</strong>
                        </span>
                        <div className={`inline-flex items-center gap-0.5 rounded-full px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider ${
                            isAwaitingPayment(order) ? 'text-indigo-700 bg-indigo-100 border border-indigo-200' :
                            isExpiredOrder(order) ? 'text-red-700 bg-red-100 border border-red-200' : getStatusStyle(order.status)
                        }`}>
                            {isAwaitingPayment(order) ? 'Awaiting payment' : isExpiredOrder(order) ? 'Expired' : getStatusDisplay(order.status)}
                        </div>
                    </div>

                    {/* Delivery Context Matrix on mobile */}
                    <div>
                        {isRentalOrder ? (
                            <>
                                <p className="font-medium text-xs text-emerald-700">Rental viewing</p>
                                <p className="text-[11px] text-gray-500">Landlord approval and viewing schedule</p>
                            </>
                        ) : order.deliveryType === 'in_person' ? (
                            <>
                                <p className="font-medium text-xs text-purple-700">In-Person Pickup</p>
                                <p className="text-[11px] text-gray-500">{order.pickupLocation || 'Location details pending'}</p>
                            </>
                        ) : order.deliveryType === 'event' ? (
                            <>
                                <p className="font-medium text-xs text-purple-700">Event Attendance</p>
                                <p className="text-[11px] text-gray-500">{order.eventLocation || 'Location details pending'}</p>
                                {order.eventDate && <p className="text-[10px] text-gray-400">{new Date(order.eventDate).toLocaleString()}</p>}
                            </>
                        ) : order.deliveryType === 'subscription' ? (
                            <>
                                <p className="font-medium text-xs text-purple-700">Subscription</p>
                                <p className="text-[11px] text-gray-500">Access granted immediately after purchase</p>
                            </>
                        ) : (
                            <>
                                <p className="font-medium text-xs text-purple-700">Digital Access Only</p>
                                <p className="text-[11px] text-gray-500">Instant Download / Stream Link Available</p>
                            </>
                        )}
                    </div>
                    <div className="flex flex-wrap justify-end gap-2">
                        <button
                            type="button"
                            onClick={() => window.open(`/api/order/${order.id}/invoice`, "_blank")}
                            className="inline-flex items-center gap-1 rounded-lg bg-white px-3 py-2 text-xs font-semibold text-slate-700 ring-1 ring-slate-200 hover:bg-slate-100"
                        >
                            <DownloadIcon size={13} />
                            Invoice
                        </button>
                        {canCancel && (
                            <button
                                type="button"
                                disabled={cancelling}
                                onClick={() => onCancel?.(order)}
                                className="inline-flex items-center rounded-lg border border-rose-200 bg-white px-3 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-50 disabled:opacity-50"
                            >
                                {cancelling ? "Cancelling…" : "Cancel order"}
                            </button>
                        )}
                    </div>
                </td>
            </tr>
        </>
    );
};

export default OrderItem;