'use client'
import Image from "next/image";
import { DotIcon } from "lucide-react";
import { useSelector } from "react-redux";
import Rating from "./Rating";
import { useState } from "react";
import RatingModal from "./RatingModal";

const OrderItem = ({ order }) => {

    const currency = process.env.NEXT_PUBLIC_CURRENCY_SYMBOL || 'kshs';
    const [ratingModal, setRatingModal] = useState(null);

    const { ratings } = useSelector(state => state.rating);

    return (
        <>
            <tr className="text-sm">
                <td className="text-left">
                    <div className="flex flex-col gap-6">
                        {order.orderItems?.map((item, index) => (
                            <div key={index} className="flex items-center gap-4">
                                <div className="w-20 aspect-square bg-slate-100 flex items-center justify-center rounded-md">
                                    <Image
                    className="h-14 w-auto object-cover rounded"
                    src={
                        typeof item?.product?.images?.[0] === 'string' ? item?.product?.images?.[0] :
                        item?.product?.images?.[0]?.src ||
                        "/placeholder-media.png"
                    }
                    alt={item?.product?.name || "product_img"}
                    width={56}
                    height={56}
                />
                                </div>
                                <div className="flex flex-col justify-center text-sm">
                                    <p className="font-medium text-slate-600 text-base">{item.product?.name || "Product"}</p>
                                    <p>{currency}{item.price || 0} Qty : {item.quantity || 1} </p>
                                    <p className="mb-1">{new Date(order.createdAt).toDateString()}</p>
                                    <div>
                                        {ratings?.find(rating => order.id === rating.orderId && item.product?.id === rating.productId)
                                            ? <Rating value={ratings.find(rating => order.id === rating.orderId && item.product?.id === rating.productId).rating} />
                                            : <button onClick={() => setRatingModal({ orderId: order.id, productId: item.product?.id })} className={`text-green-500 hover:bg-green-50 transition ${order.status === "COMPLETED" ? "" : 'hidden'}`}>Rate Product</button>
                                            }</div>
                                    {ratingModal && <RatingModal ratingModal={ratingModal} setRatingModal={setRatingModal} />}
                                </div>
                            </div>
                        ))}
                    </div>
                </td>

                <td className="text-center max-md:hidden">{currency}{order.total || 0}</td>

                <td className="text-left space-y-2 text-sm max-md:hidden px-4 py-3">
                    {order.deliveryType === 'in_person' ? (
                        <>
                            <p className="font-medium text-purple-700">In-Person Pickup</p>
                            <p className="text-xs text-gray-500">{order.pickupLocation || 'Location details pending'}</p>
                        </>
                    ) : order.deliveryType === 'event' ? (
                        <>
                            <p className="font-medium text-purple-700">Event Attendance</p>
                            <p className="text-xs text-gray-500">{order.eventLocation || 'Location details pending'}</p>
                            {order.eventDate && <p className="text-xs text-gray-500">{new Date(order.eventDate).toLocaleString()}</p>}
                        </>
                    ) : order.deliveryType === 'subscription' ? (
                        <>
                            <p className="font-medium text-purple-700">Subscription</p>
                            <p className="text-xs text-gray-500">Access granted immediately after purchase</p>
                        </>
                    ) : (
                        <>
                            <p className="font-medium text-purple-700">Digital Access Only</p>
                            <p className="text-xs text-gray-500">Instant Download / Stream Link</p>
                        </>
                    )}
                </td>

                <td className="text-left space-y-2 text-sm max-md:hidden">
                    <div
                        className={`flex items-center justify-center gap-1 rounded-full p-1 ${order.status === 'CONFIRMED'
                            ? 'text-yellow-500 bg-yellow-100'
                            : order.status === 'COMPLETED'
                                ? 'text-green-500 bg-green-100'
                                : 'text-slate-500 bg-slate-100'
                            }`}
                    >
                        <DotIcon size={10} className="scale-250" />
                        {(order.status || "").split('_').join(' ').toLowerCase() || "pending"}
                    </div>
                </td>
            </tr>
            {/* Mobile */}
           <tr className="md:hidden">
    <td colSpan={5} className="p-4 bg-slate-50 rounded-b-lg">
        {order.deliveryType === 'in_person' ? (
            <>
                <p className="font-medium text-purple-700">In-Person Pickup</p>
                <p className="text-xs text-gray-500">{order.pickupLocation || 'Location details pending'}</p>
            </>
        ) : order.deliveryType === 'event' ? (
            <>
                <p className="font-medium text-purple-700">Event Attendance</p>
                <p className="text-xs text-gray-500">{order.eventLocation || 'Location details pending'}</p>
                {order.eventDate && <p className="text-xs text-gray-500">{new Date(order.eventDate).toLocaleString()}</p>}
            </>
        ) : order.deliveryType === 'subscription' ? (
            <>
                <p className="font-medium text-purple-700">Subscription</p>
                <p className="text-xs text-gray-500">Access granted immediately after purchase</p>
            </>
        ) : (
            <>
                <p className="font-medium text-purple-700">Digital Access Only</p>
                <p className="text-xs text-gray-500">Instant Download / Stream Link Available</p>
            </>
        )}
    </td>
</tr>
            <tr>
                <td colSpan={4}>
                    <div className="border-b border-slate-300 w-6/7 mx-auto" />
                </td>
            </tr>
        </>
    )
}

export default OrderItem