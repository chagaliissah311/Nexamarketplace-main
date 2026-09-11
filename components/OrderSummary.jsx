import { PlusIcon, SquarePenIcon, XIcon } from 'lucide-react';
import React from 'react'
import AddressModal from './AddressModal';
import { useSelector } from 'react-redux';
import toast from 'react-hot-toast';

const OrderSummary = ({ 
    totalPrice, 
    items,
    paymentMethod,
    setPaymentMethod,
    mpesaPhone,
    setMpesaPhone,
    isProcessing,
    onPesapalPay,
    onMpesaPay,
    onPayHeroPay,
    onCreateOrder
}) => {

    const currency = process.env.NEXT_PUBLIC_CURRENCY_SYMBOL || 'kshs';
    const addressList = useSelector(state => state.address.list);

    const [selectedAddress, setSelectedAddress] = React.useState(null);
    const [showAddressModal, setShowAddressModal] = React.useState(false);
    const [couponCodeInput, setCouponCodeInput] = React.useState('');
    const [coupon, setCoupon] = React.useState(null);
    const [deliveryType, setDeliveryType] = React.useState('digital');
    const [pickupLocation, setPickupLocation] = React.useState('');
    const [eventLocation, setEventLocation] = React.useState('');
    const [eventDate, setEventDate] = React.useState('');
    const [buyerNotes, setBuyerNotes] = React.useState('');

    const handleCouponCode = async (event) => {
        event.preventDefault();
        const code = couponCodeInput.trim();
        if (!code) {
            toast.error('Enter a coupon code.');
            return;
        }
        try {
            const response = await fetch('/api/coupons/validate', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ code }),
            });
            const data = await response.json().catch(() => ({}));
            if (!response.ok) throw new Error(data.error || 'Coupon could not be applied');
            setCoupon(data.coupon);
            toast.success('Coupon applied.');
        } catch (error) {
            toast.error(error.message);
        }
    }

    const handlePlaceOrder = async (e) => {
        e.preventDefault();

        const orderData = {
            items: items.map(item => ({ productId: item.id, quantity: item.quantity })),
            paymentMethod
        };

        if (deliveryType !== 'digital') {
            orderData.deliveryType = deliveryType;
            if (deliveryType === 'in_person') {
                orderData.pickupLocation = pickupLocation;
            } else if (deliveryType === 'event') {
                orderData.eventLocation = eventLocation;
                orderData.eventDate = eventDate;
            }
        }

        if (buyerNotes.trim()) {
            orderData.buyerNotes = buyerNotes.trim();
        }

        if (selectedAddress) {
            orderData.shippingAddress = selectedAddress;
        }

        if (coupon) {
            orderData.couponCode = coupon.code;
        }

        if (paymentMethod === 'PESAPAL') {
            onPesapalPay(orderData);
            return;
        }

        if (paymentMethod === 'MPESA') {
            onMpesaPay(orderData);
            return;
        }

        if (paymentMethod === 'PAYHERO') {
            onPayHeroPay(orderData);
            return;
        }

        await onCreateOrder(undefined, orderData);
    };

    return (
        <div className='w-full max-w-lg lg:max-w-[340px] bg-slate-50/30 border border-slate-200 text-slate-500 text-sm rounded-xl p-7'>
            <h2 className='text-xl font-medium text-slate-600'>Payment Summary</h2>
            
            <p className='text-slate-400 text-xs my-4'>Payment Method</p>
            
            <div className='flex gap-2 items-center mt-1'>
                <input type="radio" id="MPESA" name='payment' onChange={() => setPaymentMethod('MPESA')} checked={paymentMethod === 'MPESA'} className='accent-gray-500' />
                <label htmlFor="MPESA" className='cursor-pointer font-medium text-slate-700'>M-Pesa STK</label>
            </div>
            <div className='flex gap-2 items-center mt-2'>
                <input type="radio" id="PESAPAL" name='payment' onChange={() => setPaymentMethod('PESAPAL')} checked={paymentMethod === 'PESAPAL'} className='accent-gray-500' />
                <label htmlFor="PESAPAL" className='cursor-pointer font-medium text-slate-700'>Pesapal</label>
            </div>
            <div className='flex gap-2 items-center mt-2'>
                <input type="radio" id="PAYHERO" name='payment' onChange={() => setPaymentMethod('PAYHERO')} checked={paymentMethod === 'PAYHERO'} className='accent-gray-500' />
                <label htmlFor="PAYHERO" className='cursor-pointer font-medium text-slate-700'>PayHero</label>
            </div>

            {(paymentMethod === 'MPESA' || paymentMethod === 'PESAPAL' || paymentMethod === 'PAYHERO') && (
                <div className='mt-2 animate-fadeIn'>
                    <label className='text-xs text-slate-400 block mb-1'>Payment Phone Number</label>
                    <input 
                        type="tel" 
                        placeholder="e.g. 0712345678" 
                        value={mpesaPhone}
                        onChange={(e) => setMpesaPhone(e.target.value)}
                        className='w-full border border-slate-300 p-2 rounded outline-none focus:border-green-500 text-slate-700 font-mono text-xs'
                    />
                </div>
            )}

            <div className='my-4 py-4 border-y border-slate-200 text-slate-400'>
                <p>Address</p>
                {
                    selectedAddress ? (
                        <div className='flex gap-2 items-center'>
                            <p>{selectedAddress.name}, {selectedAddress.street}, {selectedAddress.city}, {selectedAddress.state}, {selectedAddress.zip}, {selectedAddress.country}</p>
                            <SquarePenIcon onClick={() => setSelectedAddress(null)} className='cursor-pointer' size={18} />
                        </div>
                    ) : (
                        <div>
                            {
                                addressList.length > 0 && (
                                    <select className='border border-slate-400 p-2 w-full my-3 outline-none rounded' onChange={(e) => setSelectedAddress(addressList[e.target.value])} >
                                        <option value="">Select Address</option>
                                        {
                                            addressList.map((address, index) => (
                                                <option key={index} value={index}>{address.name}, {address.city}, {address.state}, {address.zip}</option>
                                            ))
                                        }
                                    </select>
                                )
                            }
                            <button type='button' className='flex items-center gap-1 text-slate-600 mt-1' onClick={() => setShowAddressModal(true)} >Add Address <PlusIcon size={18} /></button>
                        </div>
                    )
                }
            </div>
            
            <div className='my-4 py-4 border-y border-slate-200 text-slate-400'>
                <p>Delivery Type</p>
                <select 
                    value={deliveryType} 
                    onChange={(e) => setDeliveryType(e.target.value)}
                    className='border border-slate-400 p-2 w-full my-3 outline-none rounded'
                >
                    <option value="digital">Digital Download / Stream</option>
                    <option value="in_person">In-Person Pickup</option>
                    <option value="event">Event Attendance</option>
                    <option value="subscription">Subscription Service</option>
                </select>
            </div>

            {deliveryType === 'in_person' && (
                <div className='my-3'>
                    <label className='text-xs text-slate-400 block mb-1'>Pickup Location / Address</label>
                    <input 
                        type="text" 
                        placeholder="Enter pickup location or address" 
                        value={pickupLocation}
                        onChange={(e) => setPickupLocation(e.target.value)}
                        required
                        className='w-full border border-slate-300 p-2 rounded outline-none focus:border-green-500 text-slate-700 text-sm'
                    />
                </div>
            )}

            {deliveryType === 'event' && (
                <div className='my-3 space-y-3'>
                    <div>
                        <label className='text-xs text-slate-400 block mb-1'>Event Location</label>
                        <input 
                            type="text" 
                            placeholder="Enter event venue or location" 
                            value={eventLocation}
                            onChange={(e) => setEventLocation(e.target.value)}
                            required
                            className='w-full border border-slate-300 p-2 rounded outline-none focus:border-green-500 text-slate-700 text-sm'
                        />
                    </div>
                    <div>
                        <label className='text-xs text-slate-400 block mb-1'>Event Date & Time</label>
                        <input 
                            type="datetime-local"
                            value={eventDate}
                            onChange={(e) => setEventDate(e.target.value)}
                            required
                            className='w-full border border-slate-300 p-2 rounded outline-none focus:border-green-500 text-slate-700 text-sm'
                        />
                    </div>
                </div>
            )}

            <div className='my-3'>
                <label className='text-xs text-slate-400 block mb-1'>Additional Notes (Optional)</label>
                <textarea 
                    placeholder="Any special instructions for the seller..."
                    value={buyerNotes}
                    onChange={(e) => setBuyerNotes(e.target.value)}
                    rows={3}
                    className='w-full border border-slate-300 p-2 rounded outline-none focus:border-green-500 text-slate-700 text-sm resize-none'
                />
            </div>

            <div className='pb-4 border-b border-slate-200'>
                <div className='flex justify-between'>
                    <div className='flex flex-col gap-1 text-slate-400'>
                        <p>Subtotal:</p>
                        <p>Shipping:</p>
                        {coupon && <p>Coupon:</p>}
                    </div>
                    <div className='flex flex-col gap-1 font-medium text-right'>
                            <p>{currency}{totalPrice.toLocaleString()}</p>
                        <p>Free</p>
                        {coupon && <p>{`-${currency}${(coupon.discount / 100 * totalPrice).toFixed(2)}`}</p>}
                    </div>
                </div>
                {
                    !coupon ? (
                        <form onSubmit={e => toast.promise(handleCouponCode(e), { loading: 'Checking Coupon...' })} className='flex justify-center gap-3 mt-3'>
                            <input onChange={(e) => setCouponCodeInput(e.target.value)} value={couponCodeInput} type="text" placeholder='Coupon Code' className='border border-slate-400 p-1.5 rounded w-full outline-none' />
                            <button className='bg-slate-600 text-white px-3 rounded hover:bg-slate-800 active:scale-95 transition-all'>Apply</button>
                        </form>
                    ) : (
                        <div className='w-full flex items-center justify-center gap-2 text-xs mt-2'>
                            <p>Code: <span className='font-semibold ml-1'>{coupon.code.toUpperCase()}</span></p>
                            <p>{coupon.description}</p>
                            <XIcon size={18} onClick={() => setCoupon('')} className='hover:text-red-700 transition cursor-pointer' />
                        </div>
                    )
                }
            </div>
            
            <div className='flex justify-between py-4'>
                <p>Total:</p>
                <p className='font-medium text-right'>{currency}{coupon ? (totalPrice - (coupon.discount / 100 * totalPrice)).toFixed(2) : totalPrice.toLocaleString()}</p>
            </div>
            
            <button 
                onClick={handlePlaceOrder} 
                disabled={isProcessing}
                className={`w-full text-white py-2.5 rounded active:scale-95 transition-all ${isProcessing ? 'bg-slate-400 cursor-not-allowed' : 'bg-slate-700 hover:bg-slate-900'}`}
            >
                {isProcessing ? 'Opening payment...' : 'Place Order'}
            </button>

            {showAddressModal && <AddressModal setShowAddressModal={setShowAddressModal} onAddressAdded={setSelectedAddress} />}

        </div>
    )
}

export default OrderSummary
