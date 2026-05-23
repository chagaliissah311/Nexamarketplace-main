'use client'
import Image from "next/image";
import { DotIcon } from "lucide-react";
import { useSelector } from "react-redux";
import Rating from "./Rating";
import { useState } from "react";
import RatingModal from "./RatingModal";

const OrderItem = ({ order }) => {

    const currency = process.env.NEXT_PUBLIC_CURRENCY_SYMBOL || '$';
    const [ratingModal, setRatingModal] = useState(null);

    const { ratings } = useSelector(state => state.rating);

    return (
        <>
            <tr className="text-sm">
                <td className="text-left">
                    <div className="flex flex-col gap-6">
                        {order.orderItems.map((item, index) => (
                            <div key={index} className="flex items-center gap-4">
                                <div className="w-20 aspect-square bg-slate-100 flex items-center justify-center rounded-md">
                                    <Image
    className="h-14 w-auto object-cover rounded"
    src={
        item?.product?.images?.[0]?.src || 
        item?.product?.images?.[0] || 
        "/placeholder-media.png"
    }
    alt={item?.product?.name || "product_img"}
    width={56}
    height={56}
/>
                                </div>
                                <div className="flex flex-col justify-center text-sm">
                                    <p className="font-medium text-slate-600 text-base">{item.product.name}</p>
                                    <p>{currency}{item.price} Qty : {item.quantity} </p>
                                    <p className="mb-1">{new Date(order.createdAt).toDateString()}</p>
                                    <div>
                                        {ratings.find(rating => order.id === rating.orderId && item.product.id === rating.productId)
                                            ? <Rating value={ratings.find(rating => order.id === rating.orderId && item.product.id === rating.productId).rating} />
                                            : <button onClick={() => setRatingModal({ orderId: order.id, productId: item.product.id })} className={`text-green-500 hover:bg-green-50 transition ${order.status !== "DELIVERED" && 'hidden'}`}>Rate Product</button>
                                        }</div>
                                    {ratingModal && <RatingModal ratingModal={ratingModal} setRatingModal={setRatingModal} />}
                                </div>
                            </div>
                        ))}
                    </div>
                </td>

                <td className="text-center max-md:hidden">{currency}{order.total}</td>

          <td className="text-left max-md:hidden px-4 py-3">
    {order?.address ? (
        <>
            <p className="font-medium text-slate-800">{order.address.name}</p>
            <p className="text-xs text-gray-500">{order.address.city}, {order.address.country}</p>
            <p className="text-xs text-gray-400">{order.address.phone}</p>
        </>
    ) : (
        <>
            <p className="font-medium text-purple-700">Digital Access Only</p>
            <p className="text-xs text-gray-500">Instant Download / Stream Link</p>
            <p className="text-xs text-gray-400">No Shipping Address Required</p>
        </>
    )}
</td>

                <td className="text-left space-y-2 text-sm max-md:hidden">
                    <div
                        className={`flex items-center justify-center gap-1 rounded-full p-1 ${order.status === 'confirmed'
                            ? 'text-yellow-500 bg-yellow-100'
                            : order.status === 'delivered'
                                ? 'text-green-500 bg-green-100'
                                : 'text-slate-500 bg-slate-100'
                            }`}
                    >
                        <DotIcon size={10} className="scale-250" />
                        {order.status.split('_').join(' ').toLowerCase()}
                    </div>
                </td>
            </tr>
            {/* Mobile */}
           <tr className="md:hidden">
    <td colSpan={5} className="p-4 bg-slate-50 rounded-b-lg">
        {order?.address ? (
            <>
                <p className="font-medium text-slate-800">{order.address.name}, {order.address.street}</p>
                <p className="text-xs text-gray-500">{order.address.city}, {order.address.state}, {order.address.zip}</p>
                <p className="text-xs text-gray-400">{order.address.phone}</p>
            </>
        ) : (
            <>
                <p className="font-medium text-purple-700">Digital Access Only</p>
                <p className="text-xs text-gray-500">Instant Download / Stream Link Available</p>
            </>
        )}
        <br />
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