"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import Image from "next/image";

function renderNightAvailability(roomType) {
  return <div className="mt-2 flex flex-wrap gap-2">{roomType.availability.map((night) => <span key={night.date} className="rounded-lg border bg-white px-2 py-1 text-xs">{night.date}: {night.roomsLeft} left</span>)}</div>;
}

export default function HostStaysPage() {
  const [stays, setStays] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [ranges, setRanges] = useState({});
  async function load() {
    setLoading(true);
    try { const response = await fetch("/api/store/stays", { cache: "no-store" }); const data = await response.json(); if (!response.ok) throw new Error(data.error || "Could not load stays"); setStays(data.stays || []); }
    catch (e) { setError(e.message); } finally { setLoading(false); }
  }
  useEffect(() => { load(); }, []);
  function changeRange(id, key, value) { setRanges((current) => ({ ...current, [id]: { checkIn: "", checkOut: "", quantity: "1", ...(current[id] || {}), [key]: value } })); }
  async function block(stay) {
    const range = ranges[stay.id] || {};
    setBusy(stay.id); setError("");
    try {
      const response = await fetch(`/api/store/stays/${encodeURIComponent(stay.id)}/blocks`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...range, roomTypeUnitId: range.roomTypeUnitId || stay.accommodation.units[0]?.id }) });
      const data = await response.json(); if (!response.ok) throw new Error(data.error || "Could not block dates");
      setRanges((current) => ({ ...current, [stay.id]: { checkIn: "", checkOut: "" } })); await load();
    } catch (e) { setError(e.message); } finally { setBusy(""); }
  }
  async function unblock(stay, blockId, roomTypeUnitId) {
    setBusy(stay.id); setError("");
    try { const response = await fetch(`/api/store/stays/${encodeURIComponent(stay.id)}/blocks`, { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ blockId, roomTypeUnitId }) }); const data = await response.json(); if (!response.ok) throw new Error(data.error || "Could not unblock dates"); await load(); }
    catch (e) { setError(e.message); } finally { setBusy(""); }
  }
  return <main className="mx-auto max-w-5xl px-4 py-8">
    <div className="flex flex-wrap items-center justify-between gap-3"><div><Link href="/store/rentals" className="text-sm text-slate-500 underline">Back to rentals</Link><h1 className="mt-3 text-2xl font-black text-slate-800">Short stays</h1><p className="mt-1 text-sm text-slate-500">Manage your whole-place listings, nightly rates and blocked dates.</p></div><Link href="/store/rentals/stays/new" className="inline-flex min-h-11 items-center rounded-xl bg-slate-900 px-4 text-sm font-bold text-white">Add a short stay</Link></div>
    {error && <p role="alert" className="mt-4 rounded-xl bg-rose-50 p-3 text-sm text-rose-700">{error}</p>}
    {loading ? <p className="mt-6">Loading stays…</p> : stays.length === 0 ? <p className="mt-6 rounded-xl border bg-white p-5 text-sm text-slate-500">You have not listed a short stay yet.</p> : <div className="mt-6 space-y-4">{stays.map((stay) => {
      const accommodation = stay.accommodation; const unit = accommodation.units[0]; const range = ranges[stay.id] || {};
      return <article key={stay.id} className="overflow-hidden rounded-2xl border bg-white shadow-xs sm:grid sm:grid-cols-[220px_1fr]" data-testid={`host-stay-${stay.id}`}>
        <div className="relative h-44 bg-slate-100 sm:h-full">{stay.images?.[0] && <Image src={stay.images[0]} alt={stay.name} fill sizes="220px" className="object-cover" />}</div>
        <div className="p-4 sm:p-5"><div className="flex flex-wrap items-start justify-between gap-3"><div><h2 className="text-lg font-bold">{stay.name}</h2><p className="text-sm text-slate-500">{stay.location} · KES {unit.ratePlan.nightlyPrice}/night · up to {accommodation.maxGuests} guests</p></div><div className="flex gap-2"><Link href={`/rentals/stays/${stay.id}`} className="rounded-lg border px-3 py-2 text-xs font-semibold">View</Link><Link href={`/store/rentals/stays/${stay.id}/edit${accommodation.type === "HOTEL" ? "?type=HOTEL" : ""}`} className="rounded-lg border px-3 py-2 text-xs font-semibold">Edit</Link>{accommodation.type === "HOTEL" && <Link href={`/store/rentals/stays/${stay.id}/room-types/new`} className="rounded-lg border px-3 py-2 text-xs font-semibold">Add room type</Link>}</div></div>
          <section className="mt-5 border-t pt-4"><h3 className="font-bold">Room types and rooms left per night</h3>{accommodation.units.map((roomType) => <div key={roomType.id} className="mt-3 rounded-xl bg-slate-50 p-3"><p className="text-sm font-semibold">{roomType.name} · quantity {roomType.quantity} · KES {roomType.ratePlan.nightlyPrice}/night</p>{renderNightAvailability(roomType)}</div>)}<h3 className="mt-4 font-bold">Block dates</h3><div className="mt-2 grid gap-2 sm:grid-cols-[1fr_1fr_1fr_1fr_auto] sm:items-end"><label className="text-xs font-semibold">Room type<select value={range.roomTypeUnitId || unit?.id || ""} onChange={(event) => changeRange(stay.id, "roomTypeUnitId", event.target.value)} className="mt-1 min-h-11 w-full rounded-lg border px-2 text-sm">{accommodation.units.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label><label className="text-xs font-semibold">Rooms to block<input type="number" min="1" max={accommodation.units.find((item) => item.id === (range.roomTypeUnitId || unit?.id))?.quantity || 1} value={range.quantity || "1"} onChange={(event) => changeRange(stay.id, "quantity", event.target.value)} className="mt-1 min-h-11 w-full rounded-lg border px-2 text-sm" /></label><label className="text-xs font-semibold">From<input aria-label={`Block from for ${stay.name}`} type="date" value={range.checkIn || ""} onChange={(event) => changeRange(stay.id, "checkIn", event.target.value)} className="mt-1 min-h-11 w-full rounded-lg border px-2 text-sm" /></label><label className="text-xs font-semibold">To (checkout date)<input aria-label={`Block to for ${stay.name}`} type="date" min={range.checkIn || undefined} value={range.checkOut || ""} onChange={(event) => changeRange(stay.id, "checkOut", event.target.value)} className="mt-1 min-h-11 w-full rounded-lg border px-2 text-sm" /></label><button disabled={busy === stay.id} onClick={() => block(stay)} className="min-h-11 rounded-lg bg-slate-900 px-4 text-sm font-bold text-white disabled:opacity-50">Block dates</button></div>
            {accommodation.units.some((roomType) => roomType.blocks.length) && <ul className="mt-4 divide-y">{accommodation.units.flatMap((roomType) => roomType.blocks.map((item) => ({ ...item, roomType }))).map((item) => <li key={item.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm"><span>{item.roomType.name}: {new Date(item.checkIn).toISOString().slice(0, 10)} to {new Date(item.checkOut).toISOString().slice(0, 10)} · {item.quantity} rooms{item.reason ? ` · ${item.reason}` : ""}</span><button disabled={busy === stay.id} onClick={() => unblock(stay, item.id, item.roomType.id)} className="min-h-10 rounded-lg border px-3 text-xs font-semibold">Unblock</button></li>)}</ul>}
          </section>
        </div>
      </article>;
    })}</div>}
  </main>;
}
