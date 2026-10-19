"use client";

export const dynamic = "force-dynamic";

import React, { useState, useEffect, useCallback } from "react";
import Image from "next/image";
import Link from "next/link";
import { 
  Search, 
  SlidersHorizontal, 
  ArrowRight, 
  Layers, 
  Tag, 
  DollarSign, 
  Store, 
  CheckCircle2,
  Sparkles,
  RotateCcw
} from "lucide-react";

const CURRENCY_SYMBOL = process.env.NEXT_PUBLIC_CURRENCY_SYMBOL || "kshs";
export default function SearchPage() {
  const [query, setQuery] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
  const [products, setProducts] = useState([]);
  const [rentals, setRentals] = useState([]);
  const [stores, setStores] = useState([]);
  const [events, setEvents] = useState([]);
  const [fundraisers, setFundraisers] = useState([]);
  const [learning, setLearning] = useState([]);
  const [loading, setLoading] = useState(false);
  const [totalHits, setTotalHits] = useState(0);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState("");

  useEffect(() => {
    setQuery(new URLSearchParams(window.location.search).get("q") || "");
  }, []);

  const [category, setCategory] = useState(null);
  const [type, setType] = useState(null);
  const [storeName, setStoreName] = useState(null);
  const [priceMin, setPriceMin] = useState("");
  const [priceMax, setPriceMax] = useState("");
  const [onlyAvailable, setOnlyAvailable] = useState(false);

  const buildQuery = useCallback(() => {
    const params = new URLSearchParams();
    if (debouncedQuery) params.set("q", debouncedQuery);
    if (category) params.set("category", category);
    if (type) params.set("type", type);
    if (onlyAvailable) params.set("available", "true");
    if (priceMin !== "") params.set("priceMin", priceMin);
    if (priceMax !== "") params.set("priceMax", priceMax);
    if (storeName) params.set("storeName", storeName);
    return params.toString();
  }, [debouncedQuery, category, type, onlyAvailable, priceMin, priceMax, storeName]);

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedQuery(query), 500);
    return () => clearTimeout(timer);
  }, [query]);

  useEffect(() => {
    if (debouncedQuery.trim().length < 2) {
      setProducts([]);
      setRentals([]);
      setStores([]);
      setEvents([]);
      setFundraisers([]);
      setLearning([]);
      setTotalHits(0);
      setLoading(false);
      return undefined;
    }

    let cancelled = false;
    const controller = new AbortController();

    async function fetchProducts() {
      setLoading(true);
      try {
        const qs = buildQuery();
        const res = await fetch(`/api/search${qs ? `?${qs}` : ""}`, {
          signal: controller.signal,
        });
        if (!res.ok) throw new Error("Failed to fetch");
        const data = await res.json();
        if (!cancelled) {
          const results = data.results || {};
          setProducts(results.products || []);
          setRentals(results.rentals || []);
          setStores(results.stores || []);
          setEvents(results.events || []);
          setFundraisers(results.fundraisers || []);
          setLearning(results.learning || []);
          setTotalHits(data.total ?? 0);
        }
      } catch (e) {
        if (!cancelled) {
          setProducts([]);
          setRentals([]);
          setStores([]);
          setEvents([]);
          setFundraisers([]);
          setLearning([]);
          setTotalHits(0);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    fetchProducts();
    return () => { cancelled = true; controller.abort(); };
  }, [buildQuery]);

  const resetFilters = () => {
    setCategory(null);
    setType(null);
    setStoreName(null);
    setPriceMin("");
    setPriceMax("");
    setOnlyAvailable(false);
  };

  const interpretWithAi = async () => {
    if (!query.trim() || aiLoading) return;

    setAiLoading(true);
    setAiError("");

    try {
      const response = await fetch("/api/ai/search", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prompt: query.trim() }),
      });
      const responseText = await response.text();
      let data = {};

      try {
        data = JSON.parse(responseText);
      } catch {
        data = { error: `AI search returned an unexpected response (${response.status}).` };
      }

      if (!response.ok) throw new Error(data.error || "AI search is unavailable");

      if (!data.filters) throw new Error("AI search returned an invalid response.");

      const filters = data.filters || {};
      setQuery([filters.search, filters.location && `in ${filters.location}`].filter(Boolean).join(" "));
      setCategory(filters.category || null);
      setType(filters.type || null);
      setPriceMin(filters.priceMin || "");
      setPriceMax(filters.priceMax || "");
      setOnlyAvailable(Boolean(filters.onlyAvailable));
    } catch (error) {
      setAiError(error.message || "AI search is unavailable");
    } finally {
      setAiLoading(false);
    }
  };

  const categories = [
    "DRAMA_AND_THEATER", "MUSIC", "DANCE", "KENYAN_RENTAL_HOUSES", "COMEDY",
    "ART_AND_CULTURE", "FASHION_AND_BEAUTY", "FILM_AND_MEDIA",
    "LIVE_ENTERTAINMENT", "COACHING_AND_MASTERCLASSES"
  ];

  const types = ["DIGITAL_DOWNLOAD", "LIVE_STREAM_EVENT", "IN_PERSON_SESSION", "SUBSCRIPTION"];

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 antialiased">
      
      <div className="bg-white border-b border-slate-200/80 sticky top-0 z-40 shadow-sm">
        <div className="max-w-7xl mx-auto px-4 py-5 sm:px-6 lg:px-8">
          <div className="flex flex-col md:flex-row gap-4 items-center justify-between">
            
            <div>
              <h1 className="text-xl font-black text-slate-800 tracking-tight">Nexa Search</h1>
              <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Products · services · stores · events · study</p>
            </div>

            <div className="relative w-full md:max-w-2xl flex-1 group">
              <input
                type="search"
                value={query}
                onChange={e => setQuery(e.target.value)}
                onKeyDown={e => { if (e.key === "Enter" && e.altKey) interpretWithAi(); }}
              placeholder="Search anything: DJs around Eldoret, rentals, events, stores..."
                className="w-full bg-slate-100 rounded-2xl border-2 border-transparent focus-within:border-indigo-600 focus-within:bg-white transition-all duration-200 px-4 py-3.5 pl-12 pr-28 outline-none text-sm text-slate-800"
              />
              <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-indigo-600" size={18} />
              <button
                type="button"
                onClick={interpretWithAi}
                disabled={!query.trim() || aiLoading}
                title="Use AI to understand this search"
                aria-label="Use AI to understand this search"
                className="absolute right-9 top-1/2 -translate-y-1/2 inline-flex items-center gap-1 rounded-lg px-1.5 py-1 text-indigo-600 hover:bg-indigo-50 disabled:cursor-not-allowed disabled:opacity-40"
              >
                <Sparkles size={15} className={aiLoading ? "animate-pulse" : ""} />
                <span className="hidden sm:inline text-[10px] font-black uppercase tracking-wider">AI</span>
              </button>
              {query && (
                <button onClick={() => setQuery("")} className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400 bg-slate-100 px-1.5 py-0.5 rounded">
                  ESC
                </button>
              )}
              {aiError && <p className="absolute top-full mt-1 text-[11px] font-semibold text-red-500">{aiError}</p>}
            </div>

            <div className="flex items-center gap-3 w-full md:w-auto justify-end">
              <button
                onClick={() => setMobileFiltersOpen(!mobileFiltersOpen)}
                className="md:hidden flex items-center gap-2 px-4 py-3 bg-slate-100 font-bold rounded-xl text-xs uppercase tracking-wider text-slate-700"
              >
                <SlidersHorizontal size={16} />
                Filters
              </button>
              <div className="hidden md:flex items-center gap-2">
                <span className="text-[10px] font-black text-slate-400 tracking-wider uppercase">
                  {totalHits} {totalHits === 1 ? "Result" : "Results"}
                </span>
              </div>
            </div>

          </div>

          {totalHits > 0 && !loading && (
            <div className="flex flex-wrap items-center gap-2 mt-4 pt-3 border-t border-slate-100">
              {category && (
                <span className="inline-flex items-center gap-1.5 bg-indigo-50/60 border border-indigo-100 text-indigo-700 px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider">
                  {category.replace(/_/g, " ")}
                  <button onClick={() => setCategory(null)} className="text-indigo-400 hover:text-indigo-600 transition">×</button>
                </span>
              )}
              {type && (
                <span className="inline-flex items-center gap-1.5 bg-indigo-50/60 border border-indigo-100 text-indigo-700 px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider">
                  {type.replace(/_/g, " ")}
                  <button onClick={() => setType(null)} className="text-indigo-400 hover:text-indigo-600 transition">×</button>
                </span>
              )}
              {storeName && (
                <span className="inline-flex items-center gap-1.5 bg-indigo-50/60 border border-indigo-100 text-indigo-700 px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider">
                  {storeName}
                  <button onClick={() => setStoreName(null)} className="text-indigo-400 hover:text-indigo-600 transition">×</button>
                </span>
              )}
              {onlyAvailable && (
                <span className="inline-flex items-center gap-1.5 bg-indigo-50/60 border border-indigo-100 text-indigo-700 px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider">
                  Available Only
                  <button onClick={() => setOnlyAvailable(false)} className="text-indigo-400 hover:text-indigo-600 transition">×</button>
                </span>
              )}
              {(category || type || storeName || onlyAvailable) && (
                <button
                  onClick={resetFilters}
                  className="text-xs font-bold uppercase tracking-wider text-slate-400 hover:text-red-500 transition flex items-center gap-1 ml-2"
                >
                  Reset All
                </button>
              )}
            </div>
          )}

        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="flex gap-8">
          
          <aside className={`w-64 shrink-0 hidden md:block space-y-7`}>
            <SidebarFilters
              categories={categories}
              types={types}
              category={category}
              type={type}
              storeName={storeName}
              priceMin={priceMin}
              priceMax={priceMax}
              onlyAvailable={onlyAvailable}
              setCategory={setCategory}
              setType={setType}
              setStoreName={setStoreName}
              setPriceMin={setPriceMin}
              setPriceMax={setPriceMax}
              setOnlyAvailable={setOnlyAvailable}
            />
          </aside>

          <div className="flex-1">
            {loading && (
              <div className="text-center py-12 text-sm font-bold text-slate-400">Loading...</div>
            )}

            {!loading && totalHits === 0 && (
              <div className="bg-white rounded-3xl border border-slate-200/60 p-12 text-center max-w-sm mx-auto shadow-xs mt-8">
                <div className="w-12 h-12 bg-slate-50 text-slate-400 flex items-center justify-center rounded-xl mx-auto mb-3">
                  <RotateCcw size={22} />
                </div>
                <h3 className="text-base font-extrabold text-slate-800 mb-0.5">No matches yet</h3>
                <p className="text-xs text-slate-400 leading-relaxed mb-4">Try a different phrase, service, place, store, event, or course.</p>
              </div>
            )}

            {!loading && totalHits > 0 && (
              <>
                <div className="mb-4 flex items-center gap-1.5">
                  <Sparkles size={14} className="text-indigo-500" />
                  <p className="text-[10px] font-black text-slate-400 tracking-wider uppercase">
                    Showing {totalHits} top matches across NexaAfriqa
                  </p>
                </div>
                {(products.length > 0 || rentals.length > 0) && <>
                  <h2 className="mb-3 text-sm font-black uppercase tracking-wider text-slate-500">Services and listings</h2>
                  <div className="mb-8 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                  {[...products, ...rentals].map(product => (
                    <div key={product.id} className="bg-white border border-slate-200/70 rounded-3xl overflow-hidden shadow-xs hover:shadow-xl transition-all duration-300 flex flex-col group h-full">
                      
                      <div className="relative h-44 bg-slate-50 flex items-center justify-center p-4 overflow-hidden">
                        <Image
                          src={product.images?.[0] || "/placeholder.png"}
                          alt={product.name}
                          fill
                          sizes="(max-width: 768px) 100vw, 30vw"
                          className="object-contain p-2 group-hover:scale-105 transition-transform duration-300"
                        />
                        <span className={`absolute top-4 left-4 text-[9px] font-black tracking-widest px-2 py-0.5 rounded text-white uppercase ${
                          product.isAvailable ? "bg-green-600" : "bg-red-500"
                        }`}>
                          {product.isAvailable ? "Active" : "Booked"}
                        </span>
                      </div>

                      <div className="p-5 flex-1 flex flex-col">
                        <div className="flex gap-1.5 items-center mb-1.5 flex-wrap">
                          <span className="text-[9px] font-black uppercase tracking-wider text-indigo-600 bg-indigo-50 px-2 py-0.5 rounded">
                            {product.kind === "rental" ? "RENTAL" : product.type?.replace(/_/g, " ")}
                          </span>
                          <span className="text-[9px] font-bold uppercase tracking-wider text-slate-400">
                            {product.category?.replace(/_/g, " ")}
                          </span>
                        </div>

                        <h3 className="font-extrabold text-slate-800 text-sm leading-snug line-clamp-1 group-hover:text-indigo-600 transition-colors">
                          {product.name}
                        </h3>

                        <p className="text-[11px] text-slate-400 font-bold mb-2">
                          by <span className="text-slate-600">{product.store?.name || "Nexa Vendor"}</span>
                        </p>

                        {(product.store?.town || product.store?.city || product.location) && <p className="-mt-2 mb-2 text-[11px] text-slate-500">{[product.store?.town, product.store?.city].filter(Boolean).join(", ") || product.location}</p>}

                        <p className="text-xs text-slate-500 leading-relaxed line-clamp-2 mb-4">
                          {product.description}
                        </p>

                        <div className="mt-auto pt-3 border-t border-slate-100 flex items-center justify-between">
                          <div>
                            <span className="block text-[8px] font-bold text-slate-400 uppercase tracking-widest">Rate</span>
                            <span className="text-sm font-black text-slate-800">
                              {CURRENCY_SYMBOL} {product.price?.toLocaleString()}
                            </span>
                          </div>
                          
                          <Link 
                            href={`/items/${product.id}`}
                            className="p-2 bg-slate-100 group-hover:bg-indigo-600 text-slate-600 group-hover:text-white rounded-xl transition"
                          >
                            <ArrowRight size={16} />
                          </Link>
                        </div>

                      </div>

                    </div>
                  ))}
                  </div>
                </>}
                <SearchSection title="Stores and vendors" items={stores} render={(store) => (
                  <Link key={store.id} href={`/stores/${store.id}`} className="flex min-w-64 items-center gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs transition hover:border-indigo-300 hover:shadow-md">
                    <span className="relative grid size-12 shrink-0 place-items-center overflow-hidden rounded-xl bg-indigo-50 text-sm font-black text-indigo-700">{store.logo ? <Image src={store.logo} alt="" fill sizes="48px" className="object-cover"/> : store.name?.slice(0, 1)}</span>
                    <span className="min-w-0"><span className="block truncate text-sm font-bold text-slate-800">{store.name}</span><span className="block truncate text-xs text-slate-500">{[store.town, store.city, store.subCounty].filter(Boolean).join(", ") || "Vendor store"}</span></span>
                  </Link>
                )} />
                <SearchSection title="Events and auditions" items={events} render={(event) => (
                  <article key={event.id} className="flex min-w-64 items-center gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
                    {event.heroImage ? <span className="relative size-14 shrink-0 overflow-hidden rounded-xl bg-slate-100"><Image src={event.heroImage} alt="" fill sizes="56px" className="object-cover"/></span> : null}
                    <span className="min-w-0"><Link href={`/events/${event.slug}`} className="block truncate text-sm font-bold text-slate-800 hover:text-indigo-700">{event.title}</Link><span className="block truncate text-xs text-slate-500">{[event.audition && "Audition", event.category, event.venue].filter(Boolean).join(" · ")}</span>{event.store && <Link href={`/stores/${event.store.id}`} className="mt-1 block truncate text-xs font-semibold text-indigo-700 hover:underline">Vendor: {event.store.name}</Link>}</span>
                  </article>
                )} />
                <SearchSection title="Fundraisers" items={fundraisers} render={(campaign) => (
                  <Link key={campaign.id} href={`/fundraising/${campaign.slug}`} className="flex min-w-64 items-center gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs transition hover:border-indigo-300 hover:shadow-md">
                    {campaign.coverImageUrl ? <span className="relative size-14 shrink-0 overflow-hidden rounded-xl bg-slate-100"><Image src={campaign.coverImageUrl} alt="" fill sizes="56px" className="object-cover"/></span> : null}
                    <span className="min-w-0"><span className="block truncate text-sm font-bold text-slate-800">{campaign.title}</span><span className="block truncate text-xs text-slate-500">{campaign.category?.name || campaign.summary}</span></span>
                  </Link>
                )} />
                <SearchSection title="Study materials and course units" items={learning} render={(item) => (
                  <Link key={`${item.source}-${item.id}`} href={`/study?q=${encodeURIComponent(item.title)}`} className="flex min-w-64 items-center gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs transition hover:border-indigo-300 hover:shadow-md">
                    <span className="grid size-12 shrink-0 place-items-center rounded-xl bg-amber-50 text-xs font-black text-amber-700">PDF</span>
                    <span className="min-w-0"><span className="block truncate text-sm font-bold text-slate-800">{item.title}</span><span className="block truncate text-xs text-slate-500">{[item.course, item.institution, item.source].filter(Boolean).join(" · ")}</span></span>
                  </Link>
                )} />
              </>
            )}
          </div>

        </div>
      </div>

      {mobileFiltersOpen && (
        <div className="fixed inset-0 z-50 md:hidden flex">
          <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs" onClick={() => setMobileFiltersOpen(false)} />
          <div className="relative ml-auto max-w-xs w-full h-full bg-white shadow-2xl p-6 overflow-y-auto flex flex-col space-y-6">
            <div className="flex items-center justify-between border-b pb-4">
              <h2 className="font-black text-slate-800 uppercase tracking-wider text-sm">Refinement Filters</h2>
              <button onClick={() => setMobileFiltersOpen(false)} className="text-xs font-bold uppercase text-slate-400 bg-slate-100 px-2 py-1 rounded-lg">Close</button>
            </div>
            <SidebarFilters
              categories={categories}
              types={types}
              category={category}
              type={type}
              storeName={storeName}
              priceMin={priceMin}
              priceMax={priceMax}
              onlyAvailable={onlyAvailable}
              setCategory={setCategory}
              setType={setType}
              setStoreName={setStoreName}
              setPriceMin={setPriceMin}
              setPriceMax={setPriceMax}
              setOnlyAvailable={setOnlyAvailable}
            />
          </div>
        </div>
      )}
    </div>
  );
}

function SearchSection({ title, items, render }) {
  if (!items.length) return null;
  return (
    <section className="mb-8">
      <h2 className="mb-3 text-sm font-black uppercase tracking-wider text-slate-500">{title}</h2>
      <div className="flex flex-wrap gap-3">{items.map(render)}</div>
    </section>
  );
}

function SidebarFilters({
  categories, types, category, type, storeName,
  priceMin, priceMax, onlyAvailable,
  setCategory, setType, setStoreName, setPriceMin, setPriceMax, setOnlyAvailable
}) {
  const safePriceMin = priceMin ?? "";
  const safePriceMax = priceMax ?? "";
  const safeStoreName = storeName ?? "";

  return (
    <div className="space-y-6">
      
      <div className="bg-white rounded-2xl border border-slate-200/70 p-4 shadow-xs">
        <h3 className="text-xs font-black uppercase tracking-widest text-slate-400 mb-3 flex items-center gap-2">
          <Layers size={14} className="text-indigo-500" /> Main Categories
        </h3>
        <div className="space-y-1">
          {categories.map(cat => (
            <label key={cat} className="flex items-center text-xs font-semibold text-slate-600 hover:text-slate-900 transition cursor-pointer py-0.5">
              <input
                type="radio"
                name="category"
                checked={category === cat}
                onChange={() => setCategory(category === cat ? null : cat)}
                className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 w-3.5 h-3.5 mr-2"
              />
              {cat.replace(/_/g, " ")}
            </label>
          ))}
        </div>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200/70 p-4 shadow-xs">
        <h3 className="text-xs font-black uppercase tracking-widest text-slate-400 mb-3 flex items-center gap-2">
          <Tag size={14} className="text-indigo-500" /> Strategy Type
        </h3>
        <div className="space-y-1">
          {types.map(t => (
            <label key={t} className="flex items-center text-xs font-semibold text-slate-600 hover:text-slate-900 transition cursor-pointer py-0.5">
              <input
                type="radio"
                name="type"
                checked={type === t}
                onChange={() => setType(type === t ? null : t)}
                className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 w-3.5 h-3.5 mr-2"
              />
              {t.replace(/_/g, " ")}
            </label>
          ))}
        </div>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200/70 p-4 shadow-xs">
        <h3 className="text-xs font-black uppercase tracking-widest text-slate-400 mb-3 flex items-center gap-2">
          <DollarSign size={14} className="text-indigo-500" /> Rates ({CURRENCY_SYMBOL})
        </h3>
        <div className="flex items-center gap-2">
          <input
            type="number"
            placeholder="Min"
            value={safePriceMin}
            onChange={e => setPriceMin(e.target.value)}
            className="w-full bg-slate-50 border border-slate-200 font-bold rounded-xl text-xs p-2.5 outline-none focus:border-indigo-600 focus:bg-white transition text-center"
          />
          <span className="text-slate-400 text-xs">—</span>
          <input
            type="number"
            placeholder="Max"
            value={safePriceMax}
            onChange={e => setPriceMax(e.target.value)}
            className="w-full bg-slate-50 border border-slate-200 font-bold rounded-xl text-xs p-2.5 outline-none focus:border-indigo-600 focus:bg-white transition text-center"
          />
        </div>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200/70 p-4 shadow-xs">
        <h3 className="text-xs font-black uppercase tracking-widest text-slate-400 mb-3 flex items-center gap-2">
          <Store size={14} className="text-indigo-500" /> Creative Provider
        </h3>
        <input
          type="text"
          placeholder="Filter by vendor..."
          value={safeStoreName}
          onChange={e => setStoreName(e.target.value)}
          className="w-full bg-slate-50 border border-slate-200 font-bold rounded-xl text-xs p-2.5 outline-none focus:border-indigo-600 focus:bg-white transition"
        />
      </div>

      <div className="bg-white rounded-2xl border border-slate-200/70 p-4 shadow-xs">
        <h3 className="text-xs font-black uppercase tracking-widest text-slate-400 mb-3 flex items-center gap-2">
          <CheckCircle2 size={14} className="text-indigo-500" /> Availability
        </h3>
        <label className="flex items-center justify-between w-full cursor-pointer">
          <span className="text-xs font-bold text-slate-600">Active Listings Only</span>
          <input
            type="checkbox"
            checked={onlyAvailable}
            onChange={e => setOnlyAvailable(e.target.checked)}
            className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 w-4 h-4 cursor-pointer"
          />
        </label>
      </div>

    </div>
  );
}
