'use client'

import { Suspense, useCallback, useEffect, useMemo, useState } from "react"
import { useSearchParams } from "next/navigation"
import Link from "next/link"
import toast from "react-hot-toast"
import { Search, Download, FileText, ExternalLink, Filter } from "lucide-react"
import { buildPdfProxyUrl } from "@/lib/pdfProxy"

const PAGE_SIZE = 12

function StudyHubContent() {
  const searchParams = useSearchParams()
  const initialQ = searchParams.get("q") || ""
  const initialCourse = searchParams.get("courseCode") || ""
  const initialInstitution = searchParams.get("institution") || ""
  const initialFree = searchParams.get("freeOnly") === "true"

  const [q, setQ] = useState(initialQ)
  const [courseCode, setCourseCode] = useState(initialCourse)
  const [institution, setInstitution] = useState(initialInstitution)
  const [freeOnly, setFreeOnly] = useState(initialFree)
  const [items, setItems] = useState([])
  const [loading, setLoading] = useState(false)
  const [page, setPage] = useState(1)
  const [hasMore, setHasMore] = useState(false)
  const [total, setTotal] = useState(0)
  const [showFilters, setShowFilters] = useState(false)

  const search = useCallback(async (pageNum = 1, searchQuery) => {
    setLoading(true)
    try {
      const params = new URLSearchParams()
      const effectiveQ = searchQuery ?? q
      if (effectiveQ) params.set("q", effectiveQ)
      if (courseCode) params.set("courseCode", courseCode)
      if (institution) params.set("institution", institution)
      if (freeOnly) params.set("freeOnly", "true")
      params.set("page", String(pageNum))
      params.set("pageSize", String(PAGE_SIZE))

      const res = await fetch(`/api/study/search?${params}`)
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || "Search failed")

      setItems(data.items || [])
      setHasMore(data.hasMore || false)
      setPage(data.page || pageNum)
      setTotal(data.total || 0)
    } catch (err) {
      toast.error(err.message || "Failed to search study materials")
    } finally {
      setLoading(false)
    }
  }, [q, courseCode, institution, freeOnly])

  useEffect(() => {
    if (initialQ || initialCourse) {
      search(1)
    }
  }, [initialQ, initialCourse, search])

  const handleSearch = (e) => {
    e.preventDefault()
    search(1)
  }

  const quickSearches = useMemo(() => [
    { label: "BIT 212", q: "BIT 212" },
    { label: "BCS 210", q: "BCS 210" },
    { label: "Statistics", q: "Statistics" },
    { label: "Physics", q: "Physics" },
    { label: "Economics", q: "Economics" },
    { label: "Nursing", q: "Nursing" },
  ], [])

  return (
    <div className="min-h-screen bg-slate-50">
      <div className="bg-indigo-600 text-white">
        <div className="max-w-6xl mx-auto px-4 py-10">
          <h1 className="text-3xl sm:text-4xl font-bold">Study Hub</h1>
          <p className="mt-2 text-indigo-100">Search units, download PDFs, and study faster.</p>
        </div>
      </div>

      <div className="max-w-6xl mx-auto px-4 -mt-6">
        <form onSubmit={handleSearch} className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm">
          <div className="flex flex-col gap-3">
            <div className="flex items-center gap-2">
              <Search size={18} className="text-slate-400 shrink-0" />
              <input
                type="text"
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Search by unit, course code, or topic..."
                className="w-full bg-transparent outline-none placeholder-slate-400 text-sm"
              />
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setShowFilters((v) => !v)}
                className="inline-flex items-center gap-1 border border-slate-200 rounded-full px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                <Filter size={14} />
                {showFilters ? "Hide filters" : "Filters"}
              </button>
              <div className="flex flex-wrap gap-2">
                {quickSearches.map((item) => (
                    <button
                      key={item.label}
                      type="button"
                      onClick={() => {
                        setQ(item.q)
                        search(1, item.q)
                      }}
                      className="rounded-full border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                    >
                      {item.label}
                    </button>
                ))}
              </div>
              <div className="ml-auto">
                <button
                  type="submit"
                  disabled={loading}
                  className="bg-indigo-600 text-white text-xs font-bold px-5 py-2 rounded-full hover:bg-indigo-700 disabled:opacity-50 transition"
                >
                  {loading ? "Searching..." : "Search"}
                </button>
              </div>
            </div>
            {showFilters && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2">
                <input
                  type="text"
                  value={courseCode}
                  onChange={(e) => setCourseCode(e.target.value)}
                  placeholder="Course code"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />
                <input
                  type="text"
                  value={institution}
                  onChange={(e) => setInstitution(e.target.value)}
                  placeholder="Institution"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />
                <label className="inline-flex items-center gap-2 rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-700">
                  <input
                    type="checkbox"
                    checked={freeOnly}
                    onChange={(e) => setFreeOnly(e.target.checked)}
                  />
                  Free only
                </label>
              </div>
            )}
          </div>
        </form>

        <div className="py-6">
          {items.length === 0 && !loading ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center">
              <FileText className="w-12 h-12 text-slate-400 mx-auto mb-4" />
              <p className="text-slate-900 font-semibold">Search study materials</p>
              <p className="mt-2 text-sm text-slate-500">Try a course code like <span className="font-semibold">BIT 212</span> or a topic like <span className="font-semibold">revision</span>.</p>
            </div>
          ) : (
            <>
              <div className="flex items-center justify-between mb-4">
                <p className="text-sm text-slate-600">{total} result{total === 1 ? '' : 's'} found</p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {items.map((item) => (
                  <div key={item.id} className="bg-white rounded-2xl border border-slate-200 p-5 hover:shadow-md transition">
                    <div className="flex items-start justify-between gap-3 mb-2">
                      <h3 className="font-semibold text-slate-900 line-clamp-2">{item.title}</h3>
                      {item.isFree && (
                        <span className="text-[11px] font-bold text-green-700 bg-green-50 px-2 py-0.5 rounded-full shrink-0">Free</span>
                      )}
                    </div>
                    <p className="text-xs text-slate-500 mb-3 line-clamp-2">{item.description}</p>
                    <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500 mb-4">
                      {item.courseCode && <span className="rounded-full bg-slate-100 px-2 py-1">{item.courseCode}</span>}
                      {item.institution && <span className="rounded-full bg-slate-100 px-2 py-1">{item.institution}</span>}
                      <span className="rounded-full bg-slate-100 px-2 py-1">{item.downloads} downloads</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <Link
                        href={`/study/${item.id}`}
                        className="flex-1 text-center bg-indigo-600 text-white text-xs font-bold py-2 rounded-xl hover:bg-indigo-700 transition"
                      >
                        View
                      </Link>
                      {item.fileUrl && (
                        <a
                          href={buildPdfProxyUrl(item.fileUrl, item.title, true)}
                          target="_blank"
                          rel="noreferrer noopener"
                          className="inline-flex items-center justify-center gap-1 border border-slate-300 bg-white px-3 py-2 rounded-xl text-xs font-semibold text-slate-800 hover:bg-slate-50"
                        >
                          <Download size={14} />
                          PDF
                        </a>
                      )}
                    </div>
                  </div>
                ))}
              </div>
              {hasMore && (
                <div className="mt-8 text-center">
                  <button
                    onClick={() => search(page + 1)}
                    disabled={loading}
                    className="px-6 py-2.5 bg-white border border-slate-200 rounded-full text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 transition"
                  >
                    {loading ? "Loading..." : "Load More"}
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  )
}

export default function StudyHubPage() {
  return (
    <Suspense fallback={<div className="min-h-screen flex items-center justify-center">Loading...</div>}>
      <StudyHubContent />
    </Suspense>
  )
}
