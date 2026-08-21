"use client"; // 🚀 FIXED: Added use client boundary marker to allow state usage inside App Router pages

import Link from "next/link";
import { useEffect, useState } from "react";
import Loading from "@/components/Loading";
import { MapPin, Loader2, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useAuth } from "@clerk/nextjs";
import clientLogger from '@/lib/clientLogger'

export default function RentalsPage() {
  const [rentals, setRentals] = useState([]);
  const [loading, setLoading] = useState(true);
  const [booking, setBooking] = useState({ loading: false, error: "", phone: "", preferredDate: "", notes: "", paymentMethod: "MPESA" });
  const [bookingHouseId, setBookingHouseId] = useState(null);

  const openBooking = (house) => setBookingHouseId(house.id);
  const closeBooking = () => setBookingHouseId(null);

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
        // Start the selected gateway after the viewing request is created.
        if (data?.order && Number(data.order.total) > 0) {
          try {
            if (booking.paymentMethod === 'PESAPAL') {
              const pesapalRes = await fetch('/api/pesapal/checkout', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ orderIds: [data.order.id] }) });
              const pesapalData = await pesapalRes.json();
              if (pesapalRes.ok && pesapalData.redirectUrl) window.location.assign(pesapalData.redirectUrl);
              else alert(pesapalData.error || 'Pesapal checkout failed');
              return;
            }
            const stkRes = await fetch('/api/stkpush', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ amount: data.order.total, phone: booking.phone, orderId: data.order.id }),
            });
            const stkData = await stkRes.json();
            if (stkRes.ok && stkData?.success) {
              alert('Viewing booked! Complete payment on your phone.');
            } else {
              console.warn('STK push failed', stkData);
              alert(data.requiresApproval ? "Booking request sent! Awaiting landlord confirmation." : "Viewing booked — STK push failed. Please try again later.");
            }
          } catch (e) {
            console.warn('STK request error', e);
            alert(data.requiresApproval ? "Booking request sent! Awaiting landlord confirmation." : "Viewing booked — STK push failed. Please try again later.");
          }
        } else {
          alert(data.requiresApproval ? "Booking request sent! Awaiting landlord confirmation." : "Viewing booked! No payment required.");
        }
        closeBooking();
        setBooking({ loading: false, error: "", phone: "", preferredDate: "", notes: "", paymentMethod: "MPESA" });
      } else {
        setBooking((p) => ({ ...p, loading: false, error: data.error || "Booking failed" }));
      }
    } catch (err) {
      setBooking((p) => ({ ...p, loading: false, error: "Network error" }));
    }
  };

  useEffect(() => {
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

  if (loading) return <Loading />;
  if (!rentals.length) return <div className="text-center py-20 text-slate-400">No rental listings yet</div>;

  return (
    <div className="min-h-screen bg-slate-50 py-10 px-4">
      <div className="max-w-7xl mx-auto">
        <h1 className="text-3xl font-black text-slate-800 tracking-tight mb-2">Rental Homes</h1>
        <p className="text-slate-500 mb-8">Browse verified houses, bedsitters, and shop spaces</p>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {rentals.map(house => (
            <div key={house.id} className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden flex flex-col">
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
                    disabled={booking.loading}
                    className="px-4 py-2 bg-green-600 text-white text-xs font-bold rounded-xl hover:bg-green-700 transition disabled:opacity-50"
                  >
                    {booking.loading ? "Processing..." : "Book Viewing"}
                  </button>
                    <Link href={`/rentals/${house.id}`} className="px-4 py-2 bg-slate-900 text-white text-xs font-bold rounded-xl hover:bg-slate-800 transition">
                      View House
                    </Link>
                  </div>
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
              <h3 className="text-lg font-bold text-slate-800">Book a Viewing</h3>
              <button onClick={closeBooking} className="text-slate-400 hover:text-slate-600"><X size={20} /></button>
            </div>
            <div>
              <div className="flex gap-4 mb-3 text-sm font-semibold text-slate-700">
                <label><input type="radio" checked={booking.paymentMethod === 'MPESA'} onChange={() => setBooking((p) => ({ ...p, paymentMethod: 'MPESA' }))} /> M-Pesa</label>
                <label><input type="radio" checked={booking.paymentMethod === 'PESAPAL'} onChange={() => setBooking((p) => ({ ...p, paymentMethod: 'PESAPAL' }))} /> Pesapal</label>
              </div>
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
          </div>
        </div>
      )}
    </div>
  </div>
  );
}
