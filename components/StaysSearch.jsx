"use client";

import { useState } from "react";
import Image from "next/image";
import Link from "next/link";

export default function StaysSearch() {
  const [filters, setFilters] = useState({ location: "", checkIn: "", checkOut: "", guests: "1", type: "", minPrice: "", maxPrice: "", amenities: [] });
  const [stays, setStays] = useState([]);
  const [loading, setLoading] = useState(false);
  const [searched, setSearched] = useState(false);
  const [error, setError] = useState("");
  async function search(event, searchFilters = filters) {
    event?.preventDefault();
    if (Boolean(searchFilters.checkIn) !== Boolean(searchFilters.checkOut)) {
      setError("Enter both check-in and check-out dates, or leave both blank to browse stays.");
      setStays([]);
      setSearched(true);
      return;
    }
    setLoading(true);
    setSearched(true);
    setError("");
    const query = new URLSearchParams(Object.entries(searchFilters).filter(([key, value]) => key !== "amenities" && value));
    searchFilters.amenities.forEach((amenity) => query.append("amenities", amenity));
    try {
      const response = await fetch(`/api/stays?${query}`);
      const data = await response.json();
      if (!response.ok) {
        setStays([]);
        setError(data.error || "Could not search stays. Please try again.");
        return;
      }
      setStays(data.stays || []);
    } catch {
      setStays([]);
      setError("Could not connect to the stay search. Please try again.");
    } finally {
      setLoading(false);
    }
  }
  return <section>
    <form onSubmit={search} className="grid gap-3 rounded-2xl border border-slate-200 bg-white p-4 sm:grid-cols-2 lg:grid-cols-4">
      <p className="text-sm text-slate-500 sm:col-span-2 lg:col-span-4">Enter both dates to check availability, or leave both blank to browse all stays.</p>
      <input aria-label="Location" placeholder="Location" value={filters.location} onChange={(e) => setFilters({ ...filters, location: e.target.value })} className="rounded-xl border px-3 py-2 text-sm" />
      <select aria-label="Stay type" value={filters.type} onChange={(e) => setFilters({ ...filters, type: e.target.value })} className="rounded-xl border px-3 py-2 text-sm"><option value="">All stays</option><option value="SHORT_STAY">Short stays</option><option value="HOTEL">Hotels & lodgings</option></select>
      <input aria-label="Check-in" type="date" value={filters.checkIn} onChange={(e) => setFilters({ ...filters, checkIn: e.target.value })} className="rounded-xl border px-3 py-2 text-sm" />
      <input aria-label="Check-out" type="date" min={filters.checkIn || undefined} value={filters.checkOut} onChange={(e) => setFilters({ ...filters, checkOut: e.target.value })} className="rounded-xl border px-3 py-2 text-sm" />
      <input aria-label="Guests" type="number" min="1" max="20" value={filters.guests} onChange={(e) => setFilters({ ...filters, guests: e.target.value })} className="rounded-xl border px-3 py-2 text-sm" />
      <input aria-label="Minimum nightly price" type="number" min="0" step="0.01" placeholder="Min price / night" value={filters.minPrice} onChange={(e) => setFilters({ ...filters, minPrice: e.target.value })} className="rounded-xl border px-3 py-2 text-sm" />
      <input aria-label="Maximum nightly price" type="number" min="0" step="0.01" placeholder="Max price / night" value={filters.maxPrice} onChange={(e) => setFilters({ ...filters, maxPrice: e.target.value })} className="rounded-xl border px-3 py-2 text-sm" />
      <button disabled={loading} className="rounded-xl bg-slate-900 px-4 py-2 text-sm font-bold text-white disabled:opacity-60">{loading ? "Searching…" : "Search stays"}</button>
      <button type="button" disabled={loading} onClick={() => search(null, { ...filters, checkIn: "", checkOut: "" })} className="rounded-xl border px-4 py-2 text-sm font-bold text-slate-700 disabled:opacity-60">Browse all stays</button>
      <fieldset className="sm:col-span-2 lg:col-span-4"><legend className="mb-2 text-xs font-bold text-slate-600">Amenities</legend><div className="flex flex-wrap gap-2">{["Wi-Fi", "Kitchen", "Washer", "Parking", "Pool", "Air conditioning", "Heating", "Workspace", "TV", "Breakfast", "Pets allowed", "Hot water"].map((amenity) => <label key={amenity} className="flex min-h-10 items-center gap-2 rounded-lg border px-3 text-xs"><input type="checkbox" checked={filters.amenities.includes(amenity)} onChange={(event) => setFilters({ ...filters, amenities: event.target.checked ? [...filters.amenities, amenity] : filters.amenities.filter((item) => item !== amenity) })} />{amenity}</label>)}</div></fieldset>
    </form>
    {error && <p role="alert" className="mt-4 rounded-xl bg-rose-50 p-3 text-sm text-rose-700">{error}</p>}
    {searched && !loading && !error && !stays.length && <p className="mt-6 text-sm text-slate-500">No stays match those filters. Try browsing all stays or changing your dates.</p>}
    {searched && Boolean(stays.length) && <div className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">{stays.map((stay) => {
      const unit = stay.unit;
      return <Link key={stay.id} href={`/rentals/stays/${stay.id}`} className="overflow-hidden rounded-2xl border bg-white">
        <div className="relative h-48 bg-slate-100">{stay.images?.[0] ? <Image src={stay.images[0]} alt={stay.name} fill sizes="(max-width: 640px) 100vw, 33vw" className="object-cover" /> : <div className="flex h-full items-center justify-center text-sm text-slate-400">No image available</div>}</div>
        <div className="p-4"><h2 className="font-bold">{stay.name}</h2><p className="text-sm text-slate-500">{stay.location || "Location not listed"} · {stay.accommodation.type === "HOTEL" ? "Hotel / lodging" : "Short stay"}</p><p className="mt-1 text-xs text-slate-600">{stay.bedrooms ?? 0} bedroom{stay.bedrooms === 1 ? "" : "s"} · {stay.accommodation.beds} bed{stay.accommodation.beds === 1 ? "" : "s"}</p><p className="mt-2 font-black">KES {unit.ratePlan.nightlyPrice} <span className="text-xs font-normal text-slate-500">per night</span></p>{unit.roomsLeft != null && <p className="mt-1 text-xs font-semibold text-emerald-700">{unit.roomsLeft} room{unit.roomsLeft === 1 ? "" : "s"} available for those dates</p>}<p className="mt-2 text-xs text-slate-600">{stay.accommodation.amenities?.slice(0, 4).join(" · ")}</p></div>
      </Link>;
    })}</div>}
  </section>;
}
