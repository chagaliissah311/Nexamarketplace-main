"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { CalendarDays, MapPin, Search, SlidersHorizontal, Ticket } from "lucide-react";
import { format } from "date-fns";
import { admissionTiers, isAuditionOnly } from "@/lib/eventTicketing";
import Loading from "@/components/Loading";
import { eventMatchesFilters } from "@/lib/eventDiscovery";
import { getYouTubeThumbnailUrl } from "@/lib/youtube";

const initialFilters = { search: "", location: "", category: "", dateRange: "", priceMax: "", userLat: "", userLng: "" };
const lowestPrice = (event) => {
  const prices = admissionTiers(event).map((tier) => Number(tier.price)).filter(Number.isFinite);
  return prices.length ? Math.min(...prices) : 0;
};

export default function EventsPage() {
  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filters, setFilters] = useState(initialFilters);
  const [hasAmbassadorApplication, setHasAmbassadorApplication] = useState(false);

  useEffect(() => {
    fetch("/api/events?status=PUBLISHED&limit=50")
      .then((response) => response.json()).then((data) => setEvents(data.events || []))
      .catch(() => setEvents([])).finally(() => setLoading(false));
    fetch("/api/ambassadors/application-status", { cache: "no-store" })
      .then((response) => response.ok ? response.json() : null)
      .then((data) => setHasAmbassadorApplication(Boolean(data?.hasApplication)))
      .catch(() => setHasAmbassadorApplication(false));
  }, []);

  const locations = useMemo(() => [...new Set(events.map((event) => event.venue).filter(Boolean))].sort(), [events]);
  const categories = useMemo(() => [...new Set(events.map((event) => event.category || event.product?.category).filter(Boolean))].sort(), [events]);
  const visibleEvents = useMemo(() => events.filter((event) => eventMatchesFilters(event, filters)), [events, filters]);
  const setFilter = (name, value) => setFilters((current) => ({ ...current, [name]: value }));
  const useLocation = () => navigator.geolocation?.getCurrentPosition(({ coords }) => setFilters((current) => ({ ...current, userLat: coords.latitude, userLng: coords.longitude })), () => window.alert("Location permission is needed for Near you."));
  if (loading) return <Loading />;

  return (
    <main className="mx-auto max-w-7xl px-4 py-10 text-slate-700">
      <header className="overflow-hidden rounded-3xl bg-slate-950 px-6 py-10 text-white md:px-10">
        <p className="text-xs font-semibold uppercase tracking-[0.22em] text-violet-300">NexaAfriqa events</p>
        <h1 className="mt-3 max-w-3xl text-3xl font-bold md:text-5xl">Find your next unforgettable experience</h1>
        <div className="mt-3 flex flex-wrap items-center gap-4"><p className="max-w-2xl text-sm leading-6 text-slate-300">Discover verified events, see transparent availability, and pay securely with PayHero.</p><Link href="/organizer/dashboard" className="inline-flex items-center gap-2 rounded-xl bg-white px-4 py-2.5 text-sm font-semibold text-slate-900 hover:bg-slate-100">Host an event</Link><Link href="/ambassador/dashboard" className="inline-flex items-center gap-2 rounded-xl border border-white/40 px-4 py-2.5 text-sm font-semibold text-white hover:bg-white/10">{hasAmbassadorApplication ? "Access your ambassador dashboard" : "Become an ambassador"}</Link></div>
        <label className="mt-7 flex max-w-2xl items-center gap-3 rounded-2xl bg-white px-4 py-3 text-slate-900 shadow-lg">
          <Search className="h-5 w-5 text-slate-400" /><span className="sr-only">Search events or organizers</span>
          <input value={filters.search} onChange={(event) => setFilter("search", event.target.value)} className="w-full bg-transparent text-sm outline-none" placeholder="Search by event, organizer or venue" />
        </label>
      </header>

      <section aria-label="Quick event filters" className="mt-5 flex flex-wrap gap-2">
        {[["", "All events"], ["this-weekend", "This weekend"], ["today", "Today"]].map(([value, label]) => (
          <button key={label} onClick={() => setFilter("dateRange", value)} className={`rounded-full border px-4 py-2 text-sm font-medium ${filters.dateRange === value ? "border-slate-900 bg-slate-900 text-white" : "border-slate-200 bg-white text-slate-600"}`}>{label}</button>
        ))}
        <button onClick={() => setFilter("priceMax", filters.priceMax === "0.01" ? "" : "0.01")} className={`rounded-full border px-4 py-2 text-sm font-medium ${filters.priceMax === "0.01" ? "border-emerald-700 bg-emerald-700 text-white" : "border-slate-200 bg-white text-slate-600"}`}>Free events</button>
        <button onClick={useLocation} className={`rounded-full border px-4 py-2 text-sm font-medium ${filters.userLat ? "border-violet-700 bg-violet-700 text-white" : "border-slate-200 bg-white text-slate-600"}`}>Near you</button>
      </section>

      <section className="mt-5 grid gap-3 rounded-2xl border border-slate-200 bg-slate-50 p-4 md:grid-cols-[1fr_1fr_1fr_auto]">
        <label className="text-xs font-semibold uppercase tracking-wider text-slate-500">Location
          <select value={filters.location} onChange={(event) => setFilter("location", event.target.value)} className="mt-2 w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm font-normal normal-case text-slate-700"><option value="">Everywhere</option>{locations.map((location) => <option key={location}>{location}</option>)}</select>
        </label>
        <label className="text-xs font-semibold uppercase tracking-wider text-slate-500">Category
          <select value={filters.category} onChange={(event) => setFilter("category", event.target.value)} className="mt-2 w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm font-normal normal-case text-slate-700"><option value="">All categories</option>{categories.map((category) => <option key={category}>{category}</option>)}</select>
        </label>
        <label className="text-xs font-semibold uppercase tracking-wider text-slate-500">Maximum price
          <select value={filters.priceMax} onChange={(event) => setFilter("priceMax", event.target.value)} className="mt-2 w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm font-normal normal-case text-slate-700"><option value="">Any price</option><option value="0.01">Free</option><option value="1000">Up to KES 1,000</option><option value="2500">Up to KES 2,500</option><option value="5000">Up to KES 5,000</option></select>
        </label>
        <button onClick={() => setFilters(initialFilters)} className="self-end rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-600"><SlidersHorizontal className="mr-2 inline h-4 w-4" />Reset</button>
      </section>

      <div className="mt-8 flex items-end justify-between gap-4">
        <div><h2 className="text-2xl font-bold text-slate-900">Upcoming events</h2><p className="mt-1 text-sm text-slate-500">{visibleEvents.length} {visibleEvents.length === 1 ? "event" : "events"} found</p></div>
        <Link href="/organizer/dashboard" className="text-sm font-semibold text-violet-700">Organizer tools →</Link>
      </div>

      {visibleEvents.length === 0 ? <div className="mt-6 rounded-2xl border border-dashed border-slate-300 py-16 text-center"><p className="font-semibold">No events match these filters</p><button onClick={() => setFilters(initialFilters)} className="mt-3 text-sm font-semibold text-violet-700">Clear filters</button></div> : (
        <div className="mt-6 grid gap-6 md:grid-cols-2 lg:grid-cols-3">
          {visibleEvents.map((event, index) => {
            const price = lowestPrice(event);
            const auditionOnly = isAuditionOnly(event);
            const tiers = admissionTiers(event);
            const remaining = tiers.reduce((sum, tier) => sum + (tier.capacity == null ? 0 : Math.max(tier.capacity - (tier.soldCount || 0), 0)), 0);
            const soldOut = tiers.length > 0 && tiers.every((tier) => tier.capacity != null && tier.soldCount >= tier.capacity);
            const coverImage = event.heroImage || event.product?.images?.[0] || getYouTubeThumbnailUrl(event.promoVideoUrl);
            return <article key={event.id} className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm transition hover:-translate-y-0.5 hover:shadow-md">
              <div className="h-36 bg-gradient-to-br from-violet-500 via-indigo-600 to-slate-900 bg-cover bg-center p-4" style={coverImage ? { backgroundImage: `linear-gradient(to top, rgba(15,23,42,.35), rgba(15,23,42,.05)), url(${coverImage})` } : undefined}>{index < 3 && <span className="rounded-full bg-white/90 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-800">Featured</span>}</div>
              <div className="p-5"><h3 className="text-lg font-bold text-slate-900"><Link href={`/events/${event.slug}`}>{event.title}</Link></h3>
                <div className="mt-3 space-y-2 text-sm text-slate-500"><p className="flex items-center gap-2"><CalendarDays className="h-4 w-4" />{format(new Date(event.startsAt), "EEE, dd MMM · h:mm a")}</p><p className="flex items-center gap-2"><MapPin className="h-4 w-4" />{event.venue || "Venue to be confirmed"}</p></div>
                <div className="mt-5 flex items-end justify-between border-t border-slate-100 pt-4"><div><p className="text-xs text-slate-400">{auditionOnly ? "Performer applications" : "From"}</p><p className="font-bold text-slate-900">{auditionOnly ? "Audition registration" : price === 0 ? "Free" : `KES ${price.toLocaleString()}`}</p></div><div className={`text-right text-xs font-semibold ${soldOut ? "text-rose-600" : remaining > 0 && remaining <= 10 ? "text-amber-700" : "text-emerald-700"}`}><Ticket className="mr-1 inline h-4 w-4" />{auditionOnly ? "View audition times" : soldOut ? "Sold out" : remaining > 0 ? `${remaining} remaining` : "Available"}</div></div>
                <Link href={`/events/${event.slug}`} className="mt-5 flex w-full items-center justify-center rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white">View event</Link>
              </div>
            </article>;
          })}
        </div>
      )}
    </main>
  );
}
