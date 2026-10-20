"use client";

import { useEffect, useMemo, useState } from "react";
import Image from "next/image";
import Link from "next/link";

function isoDate(date) { return date.toISOString().slice(0, 10); }

export default function StayDetailClient({ productId, mockPaymentMode = false }) {
  const [stay, setStay] = useState(null);
  const [dates, setDates] = useState({ checkIn: "", checkOut: "", guests: "1", rooms: "1" });
  const [unitId, setUnitId] = useState("");
  const [quote, setQuote] = useState(null);
  const [method, setMethod] = useState(mockPaymentMode ? "MOCK" : "PAYHERO");
  const [phone, setPhone] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => { fetch(`/api/stays/${encodeURIComponent(productId)}`).then((r) => r.json()).then((d) => { if (d.product) { setStay(d); setUnitId(d.units[0]?.id || ""); } else setError(d.error || "Stay not found"); }).catch(() => setError("Could not load stay")); }, [productId]);
  useEffect(() => {
    setQuote(null);
    if (!stay || !unitId || !dates.checkIn || !dates.checkOut || dates.checkIn >= dates.checkOut) return;
    const query = new URLSearchParams({ unitId, checkIn: dates.checkIn, checkOut: dates.checkOut, guests: dates.guests, rooms: dates.rooms });
    fetch(`/api/stays/quote?${query}`).then(async (r) => { const d = await r.json(); if (!r.ok) throw new Error(d.error); setQuote(d); }).catch((e) => setError(e.message));
  }, [stay, unitId, dates]);
  const calendarDays = useMemo(() => {
    const start = stay ? new Date(`${stay.calendarStart}T00:00:00.000Z`) : new Date();
    return Array.from({ length: 60 }, (_, index) => { const date = new Date(start); date.setUTCDate(date.getUTCDate() + index); return date; });
  }, [stay]);
  const selectedUnit = stay?.units.find((unit) => unit.id === unitId);
  const roomsLeft = (date) => {
    const day = isoDate(date);
    const booked = stay.bookings.filter((range) => range.unitId === unitId && day >= isoDate(new Date(range.checkIn)) && day < isoDate(new Date(range.checkOut))).reduce((total, item) => total + item.rooms, 0);
    const blocked = stay.blocks.filter((range) => range.unitId === unitId && day >= isoDate(new Date(range.checkIn)) && day < isoDate(new Date(range.checkOut))).reduce((total, item) => total + item.quantity, 0);
    return Math.max(0, (selectedUnit?.quantity || 0) - booked - blocked);
  };
  async function checkout(event) {
    event.preventDefault(); setBusy(true); setError(""); setNotice("");
    try {
      const response = await fetch("/api/stays/bookings", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ unitId, ...dates, guests: Number(dates.guests), rooms: Number(dates.rooms), paymentMethod: method, phone }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not start booking");
      if (data.redirectUrl) window.location.assign(data.redirectUrl);
      else if (data.status === "CONFIRMED") setNotice("Payment successful — your booking is confirmed.");
      else if (data.payment === "MOCK_VERIFIED") setNotice("Mock payment verified; booking confirmed.");
      else if (data.payment === "STK_PUSH_SENT") setNotice(`${method === "PAYHERO" ? "PayHero" : "M-Pesa"} request sent. Approve the prompt within 30 minutes, then check My bookings for payment confirmation.`);
      else setNotice("Payment started. Check My bookings for confirmation.");
    } catch (e) { setError(e.message); } finally { setBusy(false); }
  }
  if (!stay) return <main className="mx-auto max-w-5xl p-8">{error || "Loading stay…"}</main>;
  const { product } = stay;
  return <main className="mx-auto max-w-5xl px-4 py-8">
    <Link href="/rentals?tab=stays" className="mb-4 inline-block text-sm text-slate-500">← Back to stays</Link>
    <div className="overflow-hidden rounded-3xl border bg-white">
      <div className="relative h-64 bg-slate-100 sm:h-96">{product.images?.[0] && <Image src={product.images[0]} alt={product.name} fill priority sizes="100vw" className="object-cover" />}</div>
      <div className="grid gap-8 p-6 md:grid-cols-[1.2fr_0.8fr]">
        <section><h1 className="text-3xl font-black">{product.name}</h1><p className="mt-1 text-slate-500">{product.location} · {stay.product.accommodation.type === "HOTEL" ? "Hotel / lodging" : "Short stay"} · Up to {stay.product.accommodation.maxGuests} guests · {stay.product.bedrooms ?? 0} bedrooms · {stay.product.accommodation.beds} beds · {stay.product.bathrooms ?? 0} bathrooms</p><p className="mt-5 whitespace-pre-line text-slate-700">{product.description}</p>
          {stay.product.accommodation.amenities?.length > 0 && <><h2 className="mt-6 text-lg font-bold">Amenities</h2><p className="mt-2 text-sm text-slate-700">{stay.product.accommodation.amenities.join(" · ")}</p></>}
          {stay.product.accommodation.houseRules && <><h2 className="mt-6 text-lg font-bold">House rules</h2><p className="mt-2 whitespace-pre-line text-sm text-slate-700">{stay.product.accommodation.houseRules}</p></>}
          <h2 className="mt-8 text-lg font-bold">Availability calendar · next 60 days</h2><div className="mt-3 grid grid-cols-7 gap-1">{calendarDays.map((day) => <div key={isoDate(day)} title={`${roomsLeft(day)} rooms left`} className={`rounded p-2 text-center text-[11px] ${roomsLeft(day) < Number(dates.rooms) ? "bg-rose-100 text-rose-700" : "bg-emerald-50 text-emerald-800"}`}>{day.getUTCDate()}<br />{roomsLeft(day)} left</div>)}</div>
          <p className="mt-6 text-sm"><strong>Check-in:</strong> {stay.product.accommodation.checkInTime || "As arranged"} · <strong>Check-out:</strong> {stay.product.accommodation.checkOutTime || "As arranged"}</p><p className="mt-2 text-sm"><strong>Cancellation:</strong> {stay.product.accommodation.cancellationPolicy} — Flexible: before check-in; Moderate: 5 days before; Strict: 14 days before. Refund processing is not automated.</p>
        </section>
        <form onSubmit={checkout} className="h-fit space-y-3 rounded-2xl border p-5"><label className="block text-xs font-bold">Room type<select value={unitId} onChange={(e) => { setUnitId(e.target.value); setDates((current) => ({ ...current, rooms: "1" })); }} className="mt-1 w-full rounded-lg border p-2 text-sm">{stay.units.map((item) => <option key={item.id} value={item.id}>{item.name} · {item.quantity} rooms · KES {item.ratePlan.nightlyPrice}/night</option>)}</select></label><p className="text-xl font-black">KES {selectedUnit?.ratePlan.nightlyPrice} <span className="text-sm font-normal">/ room / night</span></p>
          <label className="block text-xs font-bold">Check-in<input required type="date" min={stay.calendarStart} value={dates.checkIn} onChange={(e) => setDates({ ...dates, checkIn: e.target.value })} className="mt-1 w-full rounded-lg border p-2 text-sm" /></label>
          <label className="block text-xs font-bold">Check-out<input required type="date" min={dates.checkIn || stay.calendarStart} value={dates.checkOut} onChange={(e) => setDates({ ...dates, checkOut: e.target.value })} className="mt-1 w-full rounded-lg border p-2 text-sm" /></label>
          <label className="block text-xs font-bold">Rooms<input required type="number" min="1" max={selectedUnit?.quantity || 1} value={dates.rooms} onChange={(e) => setDates({ ...dates, rooms: e.target.value })} className="mt-1 w-full rounded-lg border p-2 text-sm" /></label>
          <label className="block text-xs font-bold">Guests<input required type="number" min="1" max={stay.product.accommodation.maxGuests * Number(dates.rooms)} value={dates.guests} onChange={(e) => setDates({ ...dates, guests: e.target.value })} className="mt-1 w-full rounded-lg border p-2 text-sm" /></label>
          {quote && <div className="space-y-1 border-t pt-3 text-sm"><p>{quote.nights} nights × {quote.rooms} rooms × KES {quote.nightlyPriceSnapshot}: <span className="float-right">KES {quote.subtotal}</span></p><p>Cleaning fee: <span className="float-right">KES {quote.cleaningFeeSnapshot}</span></p><p>{quote.availableRooms} rooms available</p><p className="border-t pt-2 font-bold">Total: <span className="float-right">KES {quote.totalPriceSnapshot}</span></p></div>}
          <label className="block text-xs font-bold">Payment method<select value={method} onChange={(e) => setMethod(e.target.value)} className="mt-1 w-full rounded-lg border p-2 text-sm">{mockPaymentMode ? <option value="MOCK">Mock verified payment (test only)</option> : <><option value="PAYHERO">PayHero STK</option><option value="MPESA">M-Pesa STK</option><option value="PESAPAL">Card / Pesapal</option></>}</select></label>
          {!mockPaymentMode && ["MPESA", "PAYHERO"].includes(method) && <label className="block text-xs font-bold">{method === "PAYHERO" ? "PayHero M-Pesa phone" : "M-Pesa phone"}<input required value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="2547…" className="mt-1 w-full rounded-lg border p-2 text-sm" /></label>}
          {error && <p role="status" className="text-sm text-rose-700">{error}</p>}
          {notice && <p role="status" className="text-sm font-semibold text-emerald-700">{notice}</p>}
          <button disabled={busy || !quote} className="w-full rounded-xl bg-slate-900 px-4 py-3 font-bold text-white disabled:opacity-50">{busy ? "Starting payment…" : "Hold dates and pay"}</button><p className="text-xs text-slate-500">Dates are held for 30 minutes. The booking is confirmed only after the provider verifies payment.</p><Link href="/rentals/bookings" className="block text-center text-sm underline">My bookings</Link>
        </form>
      </div>
    </div>
  </main>;
}
