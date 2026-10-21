"use client"; // 🚀 FIXED: Added use client boundary marker to allow state usage inside App Router pages

import Link from "next/link";
import Image from "next/image";
import { useEffect, useState } from "react";
import Loading from "@/components/Loading";
import { ArrowRight, CheckCircle2, MapPin, X } from "lucide-react";
import clientLogger from '@/lib/clientLogger'
import RentalAvailabilityWatchButton from "@/components/RentalAvailabilityWatchButton";
import StaysSearch from "@/components/StaysSearch";

export default function RentalsPage() {
  const [rentals, setRentals] = useState([]);
  const [loading, setLoading] = useState(true);
  const [booking, setBooking] = useState({ loading: false, error: "", phone: "", preferredDate: "", notes: "", paymentMethod: "PAYHERO" });
  const [bookingHouseId, setBookingHouseId] = useState(null);
  const [bookingConfirmation, setBookingConfirmation] = useState(null);
  const [activeTab, setActiveTab] = useState("homes");

  const openBooking = (house) => {
    setBookingConfirmation(null);
    setBookingHouseId(house.id);
  };
  const closeBooking = () => {
    setBookingHouseId(null);
    setBookingConfirmation(null);
  };

  const startBooking = async () => {
    if (!booking.phone) return setBooking((p) => ({ ...p, error: "Phone number required" }));
    const house = rentals.find((h) => h.id === bookingHouseId);
    setBooking((p) => ({ ...p, loading: true, error: "" }));
    try {
      const res = await fetch("/api/store/rentals/book", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rentalId: house.id, phone: booking.phone, paymentMethod: booking.paymentMethod, preferredDate: booking.preferredDate || undefined, notes: booking.notes || undefined }),
      });
      const data = await res.json();
      if (res.ok) {
        setBookingConfirmation({ orderId: data.order?.id, houseName: house.name });
        setBooking({ loading: false, error: "", phone: "", preferredDate: "", notes: "", paymentMethod: "PAYHERO" });
      } else {
        setBooking((p) => ({ ...p, loading: false, error: data.error || "Booking failed" }));
      }
    } catch (err) {
      setBooking((p) => ({ ...p, loading: false, error: "Network error" }));
    }
  };

  const viewingDisabled = (house) => booking.loading || house.availabilityPaused || house.isAvailable === false || house.availableUnits === 0;

  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("tab") === "stays") setActiveTab("stays");
    fetch("/api/rentals")
    .then(res => res.json())
    .then(data => {
      setRentals(data.rentals || data || []);
      setLoading(false);
    })
    .catch(err => {
      clientLogger.error("Failed to load public rentals:", err);
      setLoading(false);
    });
  }, []);

  if (loading && activeTab !== "stays") return <Loading />;
  if (activeTab === "stays") return (
    <div className="min-h-screen bg-slate-50 px-4 py-10"><div className="mx-auto max-w-7xl">
      <div className="mb-7 flex flex-wrap items-center justify-between gap-4"><div><h1 className="text-3xl font-black text-slate-800">Find a stay</h1><p className="mt-2 text-slate-500">Search short stays, hotels and lodgings by location and dates.</p></div><Link href="/rentals/bookings" className="rounded-xl border bg-white px-4 py-2 text-sm font-bold">My bookings / Host reservations</Link></div>
      <div className="mb-6 flex gap-2"><button onClick={() => setActiveTab("homes")} className="rounded-full border bg-white px-4 py-2 text-sm">Long-term homes</button><button className="rounded-full bg-slate-900 px-4 py-2 text-sm font-bold text-white">Stays</button></div>
      <StaysSearch />
    </div></div>
  );
  if (!rentals.length) return <div className="min-h-screen bg-slate-50 p-8 text-center text-slate-400"><div className="mb-5 flex justify-center gap-2"><button onClick={() => setActiveTab("homes")} className="rounded-full border bg-white px-4 py-2 text-sm">Long-term homes</button><button onClick={() => setActiveTab("stays")} className="rounded-full bg-slate-900 px-4 py-2 text-sm text-white">Stays</button></div>No rental listings yet</div>;

  return (
    <div className="min-h-screen bg-slate-50 py-10 px-4">
      <div className="max-w-7xl mx-auto">
        <h1 className="text-3xl font-black text-slate-800 tracking-tight mb-2">Rental Homes</h1>
        <p className="text-slate-500 mb-8">Browse verified houses, bedsitters, and shop spaces</p>
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3"><div className="flex gap-2"><button className="rounded-full bg-slate-900 px-4 py-2 text-sm font-bold text-white">Long-term homes</button><button onClick={() => setActiveTab("stays")} className="rounded-full border bg-white px-4 py-2 text-sm font-bold">Stays</button></div><Link href="/rentals/bookings" className="text-sm font-semibold underline">My bookings / Host reservations</Link></div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {rentals.map(house => (
            <div key={house.id} className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden flex flex-col">
              <Link href={`/rentals/${house.id}`} className="relative block h-52 bg-slate-100">
                {house.images?.[0] ? (
                  <Image src={house.images[0]} alt={house.name} fill sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw" className="object-cover" />
                ) : (
                  <span className="flex h-full items-center justify-center text-sm text-slate-400">No image available</span>
                )}
              </Link>
              <div className="p-5 flex-1 flex flex-col">
                <h3 className="font-bold text-slate-800 line-clamp-1">{house.name}</h3>
                
                <p className="text-xs text-slate-500 mt-1 flex items-center gap-1">
                  <MapPin size={12} /> {house.location || "Eldoret / Location Pending"}
                </p>

                <p className="text-sm text-slate-600 mt-3 line-clamp-3">
                  {house.description && !/Theatrical Production Script/i.test(house.description)
                    ? house.description
                    : "A well-maintained rental unit available in a secure, accessible neighborhood."}
                </p>

                {Number.isInteger(house.availableUnits) && Number.isInteger(house.totalUnits) && (
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    {house.availableUnits === 0 ? (
                      <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-bold text-slate-700">Fully booked</span>
                    ) : house.availableUnits < house.totalUnits ? (
                      <span className="rounded-full bg-amber-50 px-2.5 py-1 text-xs font-bold text-amber-800">Only {house.availableUnits} left</span>
                    ) : (
                      <span className="rounded-full bg-green-50 px-2.5 py-1 text-xs font-bold text-green-800">Available</span>
                    )}
                    {(house.availabilityPaused || house.isAvailable === false) && <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-bold text-slate-600">Paused</span>}
                    {house.availabilityUnconfirmed && <span className="rounded-full bg-orange-50 px-2.5 py-1 text-xs font-bold text-orange-800">Availability unconfirmed</span>}
                  </div>
                )}

                <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between">
                  <div>
                    <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                      {house.viewingFee ? "Viewing / Booking Fee" : "Monthly Price"}
                    </p>
                    <p className="text-sm font-black text-slate-800">
                      Ksh {house.viewingFee || house.price || 0}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                  <button
                    onClick={() => openBooking(house)}
                    disabled={viewingDisabled(house)}
                    className="px-4 py-2 bg-green-600 text-white text-xs font-bold rounded-xl hover:bg-green-700 transition disabled:opacity-50"
                  >
                    {booking.loading ? "Processing..." : house.availabilityPaused || house.availableUnits === 0 || house.isAvailable === false ? "Viewing unavailable" : "Book Viewing"}
                  </button>
                    <Link href={`/rentals/${house.id}`} className="px-4 py-2 bg-slate-900 text-white text-xs font-bold rounded-xl hover:bg-slate-800 transition">
                      View House
                    </Link>
                  </div>
                  {(house.availabilityPaused || house.availableUnits === 0 || house.isAvailable === false) && <RentalAvailabilityWatchButton rentalId={house.id} />}
                  {booking.error && (
                    <p className="text-red-600 text-xs mt-1">{booking.error}</p>
                  )}
                </div>
              </div>
            </div>
          ))}
      </div>

      {bookingHouseId && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4" onClick={closeBooking}>
          <div className="bg-white rounded-2xl p-6 max-w-md w-full space-y-4" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-slate-800">{bookingConfirmation ? "Request submitted" : "Book a Viewing"}</h3>
              <button onClick={closeBooking} className="text-slate-400 hover:text-slate-600"><X size={20} /></button>
            </div>
            {bookingConfirmation ? (
              <div className="py-2 text-center">
                <CheckCircle2 size={48} className="mx-auto text-emerald-600" aria-hidden="true" />
                <h4 className="mt-3 text-lg font-bold text-slate-900">Awaiting landlord approval</h4>
                <p className="mt-2 text-sm leading-relaxed text-slate-600">
                  Your viewing request for {bookingConfirmation.houseName} has been sent. Track the landlord&apos;s decision and any next steps in My Orders.
                </p>
                <div className="mt-5 space-y-3">
                  <Link
                    href={bookingConfirmation.orderId ? `/orders?tab=viewings&orderId=${encodeURIComponent(bookingConfirmation.orderId)}` : "/orders?tab=viewings"}
                    className="flex w-full items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 py-3 text-sm font-bold text-white transition hover:bg-slate-800"
                  >
                    Track landlord approval <ArrowRight size={16} aria-hidden="true" />
                  </Link>
                  <button
                    type="button"
                    onClick={closeBooking}
                    className="w-full rounded-xl border border-slate-200 px-4 py-3 text-sm font-semibold text-slate-600 transition hover:bg-slate-50"
                  >
                    Back to rental homes
                  </button>
                </div>
              </div>
            ) : (
              <>
            <div>
              <p className="mb-3 text-sm font-semibold text-slate-700">Payment method: PayHero</p>
              <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-1">Payment phone number <span className="text-red-500">*</span></label>
              <input type="tel" value={booking.phone} onChange={(e) => setBooking((p) => ({ ...p, phone: e.target.value }))} placeholder="2547..." className="w-full rounded-xl border border-slate-200 px-4 py-2.5 text-sm outline-none focus:border-slate-400" />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-1">Preferred Viewing Date <span className="text-slate-400">(optional)</span></label>
              <input type="date" value={booking.preferredDate} onChange={(e) => setBooking((p) => ({ ...p, preferredDate: e.target.value }))} min={new Date().toISOString().split("T")[0]} className="w-full rounded-xl border border-slate-200 px-4 py-2.5 text-sm outline-none focus:border-slate-400" />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-1">Notes for Landlord <span className="text-slate-400">(optional)</span></label>
              <textarea value={booking.notes} onChange={(e) => setBooking((p) => ({ ...p, notes: e.target.value }))} rows={2} placeholder="Preferred time, questions, etc." className="w-full rounded-xl border border-slate-200 px-4 py-2.5 text-sm outline-none focus:border-slate-400 resize-none" />
            </div>
            {booking.error && <p className="text-red-600 text-xs">{booking.error}</p>}
            <div className="flex gap-3">
              <button onClick={startBooking} disabled={booking.loading} className="flex-1 bg-green-600 text-white text-sm font-bold py-2.5 rounded-xl hover:bg-green-700 disabled:opacity-50 transition">{booking.loading ? "Submitting..." : "Submit Booking Request"}</button>
              <button onClick={closeBooking} disabled={booking.loading} className="px-4 py-2.5 border border-slate-200 text-slate-600 text-sm font-bold rounded-xl hover:bg-slate-50 transition">Cancel</button>
            </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  </div>
  );
}
