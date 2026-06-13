"use client";

import React, { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { 
  InstantSearch, 
  SearchBox, 
  Hits, 
  RefinementList, 
  ToggleRefinement, 
  RangeInput,
  SortBy,
  CurrentRefinements,
  ClearRefinements,
  useInstantSearch
} from "react-instantsearch";
import { algoliasearch } from "algoliasearch";
import { 
  Search, 
  SlidersHorizontal, 
  ArrowRight, 
  Layers, 
  Tag, 
  DollarSign, 
  Calendar, 
  Store, 
  CheckCircle2,
  Sparkles,
  RotateCcw
} from "lucide-react";

// 📡 Initialize the Public Search Client
const searchClient = algoliasearch(
  process.env.NEXT_PUBLIC_ALGOLIA_APP_ID || "",
  process.env.NEXT_PUBLIC_ALGOLIA_SEARCH_KEY || ""
);

export default function AlgoliaSearchPage() {
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 antialiased">
      <InstantSearch searchClient={searchClient} indexName="products">
        
        {/* TOP SEARCH BAR HEADER SECTION */}
        <div className="bg-white border-b border-slate-200/80 sticky top-0 z-40 shadow-sm">
          <div className="max-w-7xl mx-auto px-4 py-5 sm:px-6 lg:px-8">
            <div className="flex flex-col md:flex-row gap-4 items-center justify-between">
              
              <div>
                <h1 className="text-xl font-black text-slate-800 tracking-tight">Nexa Search</h1>
                <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Keyboard-First UX Pipeline</p>
              </div>

              {/* Autocomplete Input Container */}
              <div className="relative w-full md:max-w-2xl flex-1 group">
                <SearchBox
                  placeholder="Search talent, scripts, rental gear, or creators... (Press '/' to focus)"
                  submitIconComponent={() => <Search size={18} className="text-indigo-600" />}
                  resetIconComponent={() => <span className="text-xs font-bold text-slate-400 bg-slate-100 px-1.5 py-0.5 rounded">ESC</span>}
                  classNames={{
                    root: "w-full",
                    form: "relative flex items-center bg-slate-100 rounded-2xl border-2 border-transparent focus-within:border-indigo-600 focus-within:bg-white transition-all duration-200 overflow-hidden",
                    input: "w-full bg-transparent font-medium py-3.5 pl-12 pr-12 outline-none text-sm text-slate-800",
                    submit: "absolute inset-y-0 left-0 flex items-center pl-4 cursor-pointer",
                    reset: "absolute inset-y-0 right-0 flex items-center pr-4 cursor-pointer"
                  }}
                />
              </div>

              {/* Sorting & Control Actions */}
              <div className="flex items-center gap-3 w-full md:w-auto justify-end">
                <SortBy
                  items={[
                    { label: "Best Match", value: "products" },
                    { label: "Price: Low to High", value: "products_price_asc" },
                    { label: "Price: High to Low", value: "products_price_desc" },
                    { label: "Newest Arrivals", value: "products_created_desc" }
                  ]}
                  classNames={{
                    select: "bg-slate-100 hover:bg-slate-200/80 text-slate-700 text-xs font-bold uppercase tracking-wider py-3 px-4 rounded-xl border-none outline-none cursor-pointer transition"
                  }}
                />
                
                <button
                  onClick={() => setMobileFiltersOpen(!mobileFiltersOpen)}
                  className="md:hidden flex items-center gap-2 px-4 py-3 bg-slate-100 font-bold rounded-xl text-xs uppercase tracking-wider text-slate-700"
                >
                  <SlidersHorizontal size={16} />
                  Filters
                </button>
              </div>

            </div>

            {/* Active Refinements Micro-Ribbon */}
            <div className="flex flex-wrap items-center gap-2 mt-4 pt-3 border-t border-slate-100 empty:hidden">
              <CurrentRefinements 
                classNames={{
                  list: "flex flex-wrap gap-2 items-center",
                  item: "inline-flex items-center gap-1.5 bg-indigo-50/60 border border-indigo-100 text-indigo-700 px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider",
                  categoryLabel: "text-indigo-400/80 font-medium normal-case mr-0.5",
                  delete: "ml-1 text-indigo-400 hover:text-indigo-600 transition font-black"
                }}
              />
              <ClearRefinements
                translations={{ buttonText: 'Reset All' }}
                classNames={{
                  button: "text-xs font-bold uppercase tracking-wider text-slate-400 hover:text-red-500 transition flex items-center gap-1 ml-2"
                }}
              />
            </div>

          </div>
        </div>

        {/* MAIN BODY GRID PLATFORM */}
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
          <div className="flex gap-8">
            
            {/* 1. FACETS SIDEBAR (Desktop Side Navigation Frame) */}
            <aside className={`w-64 shrink-0 hidden md:block space-y-7`}>
              <SidebarFacetsContent />
            </aside>

            {/* 2. MAIN RESULTS DISPLAY COMPONENT */}
            <div className="flex-1">
              <SearchStatusFallback />
              <Hits hitComponent={ProductHitCard} className="w-full" classNames={{
                list: "grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6"
              }} />
            </div>

          </div>
        </div>

        {/* MOBILE DRAWER MODAL OVERLAY SHEET */}
        {mobileFiltersOpen && (
          <div className="fixed inset-0 z-50 md:hidden flex">
            <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs" onClick={() => setMobileFiltersOpen(false)} />
            <div className="relative ml-auto max-w-xs w-full h-full bg-white shadow-2xl p-6 overflow-y-auto flex flex-col space-y-6">
              <div className="flex items-center justify-between border-b pb-4">
                <h2 className="font-black text-slate-800 uppercase tracking-wider text-sm">Refinement Filters</h2>
                <button onClick={() => setMobileFiltersOpen(false)} className="text-xs font-bold uppercase text-slate-400 bg-slate-100 px-2 py-1 rounded-lg">Close</button>
              </div>
              <SidebarFacetsContent />
            </div>
          </div>
        )}

      </InstantSearch>
    </div>
  );
}

// 📦 DYNAMIC FACETED MODULE ASSEMBLY ARCHITECTURE
function SidebarFacetsContent() {
  return (
    <div className="space-y-6">
      
      {/* Category Facet Group */}
      <div className="bg-white rounded-2xl border border-slate-200/70 p-4 shadow-xs">
        <h3 className="text-xs font-black uppercase tracking-widest text-slate-400 mb-3 flex items-center gap-2">
          <Layers size={14} className="text-indigo-500" /> Main Categories
        </h3>
        <RefinementList attribute="category" limit={6} showMore={true} classNames={refinementListClasses} />
      </div>

      {/* Production Asset Strategy Types */}
      <div className="bg-white rounded-2xl border border-slate-200/70 p-4 shadow-xs">
        <h3 className="text-xs font-black uppercase tracking-widest text-slate-400 mb-3 flex items-center gap-2">
          <Tag size={14} className="text-indigo-500" /> Strategy Type
        </h3>
        <RefinementList attribute="type" classNames={refinementListClasses} />
      </div>

      {/* Dynamic Price Range Matrix */}
      <div className="bg-white rounded-2xl border border-slate-200/70 p-4 shadow-xs">
        <h3 className="text-xs font-black uppercase tracking-widest text-slate-400 mb-3 flex items-center gap-2">
          <DollarSign size={14} className="text-indigo-500" /> Rates (Kshs)
        </h3>
        <RangeInput 
          attribute="price" 
          classNames={{
            form: "flex items-center gap-2",
            input: "w-full bg-slate-50 border border-slate-200 font-bold rounded-xl text-xs p-2.5 outline-none focus:border-indigo-600 focus:bg-white transition text-center",
            submit: "bg-slate-900 text-white font-bold text-xs uppercase px-3 py-2.5 rounded-xl hover:bg-slate-800 transition"
          }}
        />
      </div>

      {/* Origin Provider Store Facets */}
      <div className="bg-white rounded-2xl border border-slate-200/70 p-4 shadow-xs">
        <h3 className="text-xs font-black uppercase tracking-widest text-slate-400 mb-3 flex items-center gap-2">
          <Store size={14} className="text-indigo-500" /> Creative Providers
        </h3>
        <RefinementList attribute="storeName" searchable={true} placeholder="Search Vendors..." classNames={refinementListClasses} />
      </div>

      {/* Booking State Availability Checkbox */}
      <div className="bg-white rounded-2xl border border-slate-200/70 p-4 shadow-xs">
        <h3 className="text-xs font-black uppercase tracking-widest text-slate-400 mb-3 flex items-center gap-2">
          <CheckCircle2 size={14} className="text-indigo-500" /> Marketplace State
        </h3>
        <ToggleRefinement 
          attribute="isAvailable" 
          label="Show Instantly Available Only" 
          value={true}
          classNames={{
            root: "w-full text-xs font-bold text-slate-600 hover:text-slate-800 cursor-pointer",
            label: "flex items-center justify-between w-full cursor-pointer",
            checkbox: "rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 w-4 h-4 ml-2 cursor-pointer"
          }}
        />
      </div>

    </div>
  );
}

// 📇 PRODUCT MATCH CARD HIT ELEMENT
function ProductHitCard({ hit }) {
  return (
    <div className="bg-white border border-slate-200/70 rounded-3xl overflow-hidden shadow-xs hover:shadow-xl transition-all duration-300 flex flex-col group h-full">
      
      {/* Hit Card Image Frame Wrapper */}
      <div className="relative h-44 bg-slate-50 flex items-center justify-center p-4 overflow-hidden">
        <Image
          src={hit.images?.[0] || "/placeholder.png"}
          alt={hit.name}
          fill
          sizes="(max-width: 768px) 100vw, 30vw"
          className="object-contain p-2 group-hover:scale-105 transition-transform duration-300"
        />
        <span className={`absolute top-4 left-4 text-[9px] font-black tracking-widest px-2 py-0.5 rounded text-white uppercase ${
          hit.isAvailable ? "bg-green-600" : "bg-red-500"
        }`}>
          {hit.isAvailable ? "Active" : "Booked"}
        </span>
      </div>

      {/* Hit Description Meta Blocks */}
      <div className="p-5 flex-1 flex flex-col">
        <div className="flex gap-1.5 items-center mb-1.5 flex-wrap">
          <span className="text-[9px] font-black uppercase tracking-wider text-indigo-600 bg-indigo-50 px-2 py-0.5 rounded">
            {hit.type?.replace(/_/g, " ")}
          </span>
          <span className="text-[9px] font-bold uppercase tracking-wider text-slate-400">
            {hit.category?.replace(/_/g, " ")}
          </span>
        </div>

        <h3 className="font-extrabold text-slate-800 text-sm leading-snug line-clamp-1 group-hover:text-indigo-600 transition-colors">
          {hit.name}
        </h3>

        <p className="text-[11px] text-slate-400 font-bold mb-2">
          by <span className="text-slate-600">{hit.storeName}</span>
        </p>

        <p className="text-xs text-slate-500 leading-relaxed line-clamp-2 mb-4">
          {hit.description}
        </p>

        {/* Pricing Layout Container Row */}
        <div className="mt-auto pt-3 border-t border-slate-100 flex items-center justify-between">
          <div>
            <span className="block text-[8px] font-bold text-slate-400 uppercase tracking-widest">Rate</span>
            <span className="text-sm font-black text-slate-800">
              Kshs {hit.price?.toLocaleString()}
            </span>
          </div>
          
          <Link 
            href={`/items/${hit.objectID}`}
            className="p-2 bg-slate-100 group-hover:bg-indigo-600 text-slate-600 group-hover:text-white rounded-xl transition"
          >
            <ArrowRight size={16} />
          </Link>
        </div>

      </div>

    </div>
  );
}

// ⚠️ STATUS HANDLER FOR EMPTY STATES AND COUNTERS
function SearchStatusFallback() {
  const { results } = useInstantSearch();

  if (!results || results.nbHits === 0) {
    return (
      <div className="bg-white rounded-3xl border border-slate-200/60 p-12 text-center max-w-sm mx-auto shadow-xs mt-8">
        <div className="w-12 h-12 bg-slate-50 text-slate-400 flex items-center justify-center rounded-xl mx-auto mb-3">
          <RotateCcw size={22} />
        </div>
        <h3 className="text-base font-extrabold text-slate-800 mb-0.5">No Matches Located</h3>
        <p className="text-xs text-slate-400 leading-relaxed mb-4">Try clearing active refinement criteria to view inventory options.</p>
      </div>
    );
  }

  return (
    <div className="mb-4 flex items-center gap-1.5">
      <Sparkles size={14} className="text-indigo-500" />
      <p className="text-[10px] font-black text-slate-400 tracking-wider uppercase">
        Located {results.nbHits} Available Marketplace Assets
      </p>
    </div>
  );
}

// Global reuse styles configuration block
const refinementListClasses = {
  list: "space-y-1.5 mt-1",
  item: "flex items-center text-xs font-semibold text-slate-600 hover:text-slate-900 transition",
  label: "flex items-center justify-between w-full cursor-pointer py-0.5",
  checkbox: "rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 w-3.5 h-3.5 mr-2",
  count: "bg-slate-100 text-slate-400 font-bold px-1.5 py-0.5 rounded text-[9px] ml-auto",
  noResults: "text-xs font-medium text-slate-400 italic pt-1",
  showMore: "text-[10px] font-bold uppercase tracking-wider text-indigo-600 hover:text-indigo-800 mt-2 block transition"
};