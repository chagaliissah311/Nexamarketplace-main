"use client"; // 🚀 FIXED: Added use client boundary marker to allow state usage inside App Router pages

import Link from "next/link";
import { useEffect, useState } from "react";
import Loading from "@/components/Loading";
import { MapPin, Loader2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useAuth } from "@clerk/nextjs";
import clientLogger from '@/lib/clientLogger'

export default function RentalsPage() {
  const [rentals, setRentals] = useState([]);
  const [loading, setLoading] = useState(true);
  const [booking, setBooking] = useState({ loading: false, error: "", phone: "" });

  const handleBookViewing = async (house) => {
    const phone = prompt("Enter M-Pesa phone number (2547...):");
    if (!phone) return;

    setBooking({ loading: true, error: "", phone });
    try {
      const res = await fetch("/api/store/rentals/book", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rentalId: house.id, phone }),
      });
      const data = await res.json();
      if (res.ok) {
        alert("Viewing booked! Complete payment on your phone.");
      } else {
        setBooking({ loading: false, error: data.error || "Booking failed", phone });
      }
    } catch (err) {
      setBooking({ loading: false, error: "Network error", phone });
    } finally {
      setBooking((prev) => ({ ...prev, loading: false }));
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
                      onClick={() => handleBookViewing(house)}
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
      </div>
    </div>
  );
}
