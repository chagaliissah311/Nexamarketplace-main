"use client";
import { categories } from "@/assets/assets";
import { useState, useEffect } from 'react'

const CategoriesMarquee = () => {
  const [config, setConfig] = useState(null);
  const [useFallback, setUseFallback] = useState(false);

  useEffect(() => {
    fetch('/api/homepage')
      .then(r => r.ok ? r.json() : Promise.reject())
      .then(data => setConfig(data))
      .catch(() => setUseFallback(true));
  }, []);

  const displayCategories = config?.categories || categories;

  return (
    <div className="overflow-hidden w-full relative max-w-7xl mx-auto select-none group sm:my-20">
      <div className="absolute left-0 top-0 h-full w-20 z-10 pointer-events-none bg-gradient-to-r from-white to-transparent" />
      <div className="flex min-w-[200%] animate-[marqueeScroll_10s_linear_infinite] sm:animate-[marqueeScroll_40s_linear_infinite] group-hover:[animation-play-state:paused] gap-4" >
        {[...displayCategories, ...displayCategories, ...displayCategories, ...displayCategories].map((company, index) => (
          <button key={index} className="px-5 py-2 bg-slate-100 rounded-lg text-slate-500 text-xs sm:text-sm hover:bg-orange-500 hover:text-white active:scale-95 transition-all duration-300">
            {company}
          </button>
        ))}
      </div>
      <div className="absolute right-0 top-0 h-full w-20 md:w-40 z-10 pointer-events-none bg-gradient-to-l from-white to-transparent" />
    </div>
  );
};

export default CategoriesMarquee;