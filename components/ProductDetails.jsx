'use client'

import { addToCart } from "@/lib/features/cart/cartSlice";
import { StarIcon, TagIcon, Globe2Icon, ShieldCheckIcon, StoreIcon, SparklesIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { useUser } from "@clerk/nextjs";
import Image from "next/image";
import Counter from "./Counter";
import { useDispatch, useSelector } from "react-redux";
import { toast } from "react-hot-toast";
import { formatCategoryLabel, formatPrice } from "@/lib/storefrontFormatting";

const ProductDetails = ({ product }) => {

    const productId = product.id;
    const currency = process.env.NEXT_PUBLIC_CURRENCY_SYMBOL || 'kshs';
    const calendarDays = 14;
    const displayPrice = Number.isFinite(Number(product.price)) ? `${currency}${Number(product.price).toLocaleString()}` : formatPrice(product.price);
    const displayMrp = Number.isFinite(Number(product.mrp)) ? `${currency}${Number(product.mrp).toLocaleString()}` : null;
    const categoryLabel = product.category ? formatCategoryLabel(product.category) : 'Marketplace';
    const typeLabel = product.type ? product.type.replace(/[_-]+/g, ' ').replace(/\b\w/g, char => char.toUpperCase()) : 'Listing';
    const discountPercent = Number(product.mrp) > Number(product.price) ? Math.round(((Number(product.mrp) - Number(product.price)) / Number(product.mrp)) * 100) : 0;

    const cart = useSelector(state => state.cart.cartItems);
    const dispatch = useDispatch();
    const { isLoaded, user } = useUser();
    const isOwnService = Boolean(user?.id && user.id === product.store?.userId);

    const router = useRouter()

    const [mainImage, setMainImage] = useState(product.images?.[0] || "/placeholder.png");
    const [selectedDate, setSelectedDate] = useState(null);
    const [bookingDateLoading, setBookingDateLoading] = useState(false);
    const [calendarStartDate, setCalendarStartDate] = useState(new Date().toISOString());
    const [availabilityLoading, setAvailabilityLoading] = useState(false);
    const [availability, setAvailability] = useState(product.availability || []);
    const [serviceFormOpen, setServiceFormOpen] = useState(false);
    const [serviceBooking, setServiceBooking] = useState({ eventDate: "", location: "", requirements: "", durationMinutes: 120 });
    const [serviceBookingLoading, setServiceBookingLoading] = useState(false);

    const addToCartHandler = () => {
        dispatch(addToCart({ productId }))
    }

    const handleServiceQuoteClick = () => {
        if (!isLoaded) return;
        if (!user) {
            router.push("/sign-in");
            return;
        }
        setServiceFormOpen(true);
    };

    const averageRating = product.rating && product.rating.length > 0
        ? product.rating.reduce((acc, item) => acc + item.rating, 0) / product.rating.length
        : 0

    const dynamicAvailability = useMemo(() => availability || product.availability || [], [availability, product.availability]);
    const isRentalProduct = product.category === "KENYAN_RENTAL_HOUSES";
    const isBookableService = product.type === "IN_PERSON_SESSION" && product.isCustomService === true && !isRentalProduct;
    const hasAvailability = dynamicAvailability.length > 0;

    useEffect(() => {
        setAvailability(product.availability || []);
    }, [product.availability]);

    useEffect(() => {
        if (dynamicAvailability.length && !selectedDate) {
            setSelectedDate(dynamicAvailability.find((day) => day.isAvailable) || dynamicAvailability[0]);
        }
    }, [dynamicAvailability, selectedDate]);

    useEffect(() => {
        const fetchAvailability = async () => {
            setAvailabilityLoading(true);
            try {
                const res = await fetch(`/api/product/retrieve?id=${encodeURIComponent(productId)}&startDate=${encodeURIComponent(calendarStartDate)}&days=${calendarDays}`);
                const data = await res.json();
                if (res.ok && data.product?.availability) {
                    setAvailability(data.product.availability);
                }
            } catch (err) {
                console.error("Failed to fetch availability:", err);
            } finally {
                setAvailabilityLoading(false);
            }
        };

        fetchAvailability();
    }, [calendarStartDate, productId]);

    const handleBookSelectedDate = async () => {
        if (!selectedDate || !selectedDate.isAvailable) return;

        setBookingDateLoading(true);
        try {
            const startDate = selectedDate.date;
            const endDate = new Date(new Date(startDate).getTime() + 24 * 60 * 60 * 1000).toISOString();
            const res = await fetch("/api/rentals/bookings", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ productId, startDate, endDate, note: `Requested availability for ${selectedDate.label}` }),
            });
            const data = await res.json();

            if (!res.ok) {
                toast.error(data?.error || "Unable to book this date");
                return;
            }

            toast.success("Booking request submitted");
        } catch (error) {
            toast.error("Unable to book this date right now");
        } finally {
            setBookingDateLoading(false);
        }
    };

    const handleServiceBooking = async (event) => {
        event.preventDefault();
        if (isOwnService) {
            toast.error("You cannot request a quote for your own service.");
            return;
        }
        setServiceBookingLoading(true);
        try {
            const response = await fetch("/api/services/bookings", {
                method: "POST",
                headers: { "Content-Type": "application/json", "Idempotency-Key": crypto.randomUUID() },
                body: JSON.stringify({ productId, ...serviceBooking }),
            });
            const data = await response.json().catch(() => ({}));
            if (!response.ok) throw new Error(data.error || "Unable to request service");
            toast.success("Service inquiry sent");
            router.push("/services/bookings");
        } catch (error) {
            toast.error(error.message || "Unable to request service");
        } finally {
            setServiceBookingLoading(false);
        }
    };

    const statusStyles = {
        AVAILABLE: "bg-green-50 text-green-700 border-green-200",
        BUSY: "bg-amber-50 text-amber-700 border-amber-200",
        BOOKED: "bg-slate-100 text-slate-700 border-slate-200",
    };

    return (
        <div className="flex max-lg:flex-col gap-12">
            <div className="flex max-sm:flex-col-reverse gap-3">
                <div className="flex sm:flex-col gap-3">
                    {product.images?.map((image, index) => (
                        <div key={index} onClick={() => setMainImage(image)} className="bg-slate-100 flex items-center justify-center size-26 rounded-lg group cursor-pointer overflow-hidden">
                            <Image src={image} className="h-full w-full object-cover group-hover:scale-103 group-active:scale-95 transition" alt="" width={45} height={45} />
                        </div>
                    ))}
                </div>
                <div className="relative flex justify-center items-center h-100 sm:size-113 bg-slate-100 rounded-lg overflow-hidden">
                    <Image src={mainImage} alt="" width={500} height={500} sizes="(max-width: 768px) 100vw, 40vw" className="h-full w-full object-cover" />
                </div>
            </div>
            <div className="flex-1">
                <div className="mb-3 flex flex-wrap items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.18em] text-slate-500">
                    <span className="rounded-full bg-slate-100 px-2.5 py-1">{categoryLabel}</span>
                    <span className="rounded-full bg-violet-50 px-2.5 py-1 text-violet-700">{typeLabel}</span>
                </div>
                <h1 className="text-3xl font-semibold text-slate-800">{product.name}</h1>
                <div className='mt-3 flex items-center gap-3'>
                    <div className='flex items-center'>
                        {Array(5).fill('').map((_, index) => (
                            <StarIcon key={index} className='w-3 h-3 sm:w-3.5 sm:h-3.5 md:w-4 md:h-4 text-transparent' fill={averageRating >= index + 1 ? "#00C950" : "#D1D5DB"} />
                        ))}
                    </div>
                    <p className="text-sm text-slate-500">{product.rating?.length || 0} review{(product.rating?.length || 0) === 1 ? '' : 's'}</p>
                </div>
                <div className="mt-6 flex flex-wrap items-end gap-3 text-2xl font-semibold text-slate-800">
                    <p>{displayPrice}</p>
                    {displayMrp && <p className="text-xl text-slate-500 line-through">{displayMrp}</p>}
                </div>
                <div className="mt-3 flex items-center gap-2 text-slate-500">
                    <TagIcon size={14} />
                    <p>{discountPercent > 0 ? `Save ${discountPercent}% today` : 'Curated listing with verified seller details'}</p>
                </div>
                {isBookableService && <div className="mt-6 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-950"><p className="font-semibold">Pay 50% upfront, then the balance after the work.</p><p className="mt-1">Request a quote and accept the agreed price. Your deposit confirms the booking. Pay the remaining balance after you approve the completed work.</p></div>}
                <div className="mt-10 flex flex-wrap items-center gap-5">
                    {!isBookableService && (
                        cart[productId] && (
                            <div className="flex flex-col gap-3">
                                <p className="text-lg text-slate-800 font-semibold">Quantity</p>
                                <Counter productId={productId} />
                            </div>
                        )
                    )}
                    {!isBookableService && <button data-testid="add-to-cart" disabled={!product.isAvailable && !cart[productId]} onClick={() => !cart[productId] ? addToCartHandler() : router.push('/cart')} className="bg-slate-800 text-white px-10 py-3 text-sm font-medium rounded hover:bg-slate-900 active:scale-95 transition disabled:cursor-not-allowed disabled:opacity-50">
                        {cart[productId] ? 'View Cart' : product.isAvailable ? 'Add to Cart' : 'Unavailable'}
                    </button>}
                    {isBookableService && (isOwnService
                        ? <p className="text-sm text-slate-500">This is your service listing. You cannot request a quote for your own service.</p>
                        : <button data-testid="request-viewing" disabled={!isLoaded} onClick={handleServiceQuoteClick} className="rounded bg-indigo-600 px-6 py-3 text-sm font-medium text-white hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50">{!isLoaded ? "Loading..." : user ? "Request a quote" : "Sign in to request a quote"}</button>)}
                </div>
                {isBookableService && serviceFormOpen && !isOwnService && user && <form onSubmit={handleServiceBooking} className="mt-5 grid gap-3 rounded-xl border border-indigo-100 bg-indigo-50/40 p-4 sm:grid-cols-2">
                    <label className="text-sm font-medium text-slate-700">Event date<input required type="datetime-local" value={serviceBooking.eventDate} onChange={(e) => setServiceBooking({...serviceBooking, eventDate: e.target.value})} className="mt-1 w-full rounded-lg border bg-white px-3 py-2"/></label>
                    <label className="text-sm font-medium text-slate-700">Location<input required value={serviceBooking.location} onChange={(e) => setServiceBooking({...serviceBooking, location: e.target.value})} className="mt-1 w-full rounded-lg border bg-white px-3 py-2" placeholder="Venue or town"/></label>
                    <label className="text-sm font-medium text-slate-700">Duration (minutes)<input min="30" max="10080" type="number" value={serviceBooking.durationMinutes} onChange={(e) => setServiceBooking({...serviceBooking, durationMinutes: e.target.value})} className="mt-1 w-full rounded-lg border bg-white px-3 py-2"/></label>
                    <label className="text-sm font-medium text-slate-700 sm:col-span-2">Requirements<textarea required value={serviceBooking.requirements} onChange={(e) => setServiceBooking({...serviceBooking, requirements: e.target.value})} className="mt-1 min-h-24 w-full rounded-lg border bg-white px-3 py-2" placeholder="Audience size, equipment, schedule and expected deliverables"/></label>
                    <button disabled={serviceBookingLoading} className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50 sm:col-span-2">{serviceBookingLoading ? "Sending…" : "Send inquiry"}</button>
                </form>}
                {hasAvailability && (
                    <div className="mt-8 rounded-xl border border-slate-200 bg-slate-50 p-4">
                        <div className="flex items-center justify-between gap-2">
                            <div>
                                <h2 className="text-base font-semibold text-slate-800">Availability calendar</h2>
                                <p className="text-sm text-slate-500">Pick an open day to request a booking or see vendor busy dates.</p>
                            </div>
                            <span className="text-sm text-slate-500">{selectedDate?.label || "Select a date"}</span>
                        </div>
                        <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                            <div className="flex items-center gap-2">
                                <button
                                    type="button"
                                    onClick={() => setCalendarStartDate(new Date(new Date(calendarStartDate).getTime() - calendarDays * 86400000).toISOString())}
                                    className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-700 hover:bg-slate-50"
                                >
                                    Previous
                                </button>
                                <span className="text-sm font-semibold text-slate-700">
                                    {new Date(calendarStartDate).toLocaleDateString("en", { month: "long", year: "numeric" })}
                                </span>
                                <button
                                    type="button"
                                    onClick={() => setCalendarStartDate(new Date(new Date(calendarStartDate).getTime() + calendarDays * 86400000).toISOString())}
                                    className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-700 hover:bg-slate-50"
                                >
                                    Next
                                </button>
                            </div>
                            <div className="grid gap-2 md:grid-cols-[auto_auto_auto] items-center text-xs text-slate-500">
                                <div className="inline-flex items-center gap-2 rounded-full border border-green-200 bg-green-50 px-3 py-1 text-green-700">
                                    <span className="h-2.5 w-2.5 rounded-full bg-green-600"></span>
                                    Open
                                </div>
                                <div className="inline-flex items-center gap-2 rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-amber-700">
                                    <span className="h-2.5 w-2.5 rounded-full bg-amber-600"></span>
                                    Busy
                                </div>
                                <div className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-slate-100 px-3 py-1 text-slate-700">
                                    <span className="h-2.5 w-2.5 rounded-full bg-slate-500"></span>
                                    Booked
                                </div>
                            </div>
                        </div>
                        <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3">
                            {availability.map((day) => (
                                <button
                                    key={day.date}
                                    onClick={() => setSelectedDate(day)}
                                    className={`rounded-lg border px-3 py-2 text-left text-sm transition ${selectedDate?.date === day.date ? "border-slate-800 bg-white shadow-sm" : "border-slate-200 bg-white/70"} ${statusStyles[day.status] || "bg-white text-slate-700"}`}
                                >
                                    <div className="font-medium">{day.label}</div>
                                    <div className="text-xs uppercase tracking-wide">{day.status.toLowerCase()}</div>
                                </button>
                            ))}
                        </div>
                        {isRentalProduct ? (
                            <div className="mt-4 flex flex-wrap items-center gap-3">
                                <button
                                    onClick={handleBookSelectedDate}
                                    disabled={!selectedDate || !selectedDate.isAvailable || bookingDateLoading}
                                    className="rounded-lg bg-slate-800 px-4 py-2 text-sm font-medium text-white disabled:cursor-not-allowed disabled:opacity-50"
                                >
                                    {bookingDateLoading ? "Submitting..." : `Request booking for ${selectedDate?.label || "selected date"}`}
                                </button>
                                <p className="text-sm text-slate-500">Green means open, amber means vendor blocked, and blue means already booked.</p>
                            </div>
                        ) : (
                            <div className="mt-4 text-sm text-slate-500">This product is currently blocked on the days shown in amber. You can see vendor busy dates before purchase.</div>
                        )}
                    </div>
                )}
                <hr className="border-gray-300 my-5" />
                <div className="grid gap-3 text-slate-600 sm:grid-cols-3">
                    <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3">
                        <Globe2Icon className="text-slate-500" size={16} />
                        <span className="text-sm">Local delivery & pickup options</span>
                    </div>
                    <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3">
                        <ShieldCheckIcon className="text-slate-500" size={16} />
                        <span className="text-sm">Secure checkout and verified seller</span>
                    </div>
                    <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3">
                        <StoreIcon className="text-slate-500" size={16} />
                        <span className="text-sm">Seller profile available on request</span>
                    </div>
                </div>

            </div>
        </div>
    )
}

export default ProductDetails
