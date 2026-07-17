'use client'

import { useEffect, useState } from "react"
import Link from "next/link"
import { useUser } from "@clerk/nextjs"

const GUIDE_SLUGS = [
  { slug: "modern-dance", label: "Modern Dance" },
  { slug: "theatre-play", label: "Theatre Play" }
]

export default function AdminGuidesPage() {
  const { isLoaded, user } = useUser()
  const [isAdmin, setIsAdmin] = useState(false)
  const [authChecked, setAuthChecked] = useState(false)
  const [guideFiles, setGuideFiles] = useState({})
  const [guideUrls, setGuideUrls] = useState({})
  const [status, setStatus] = useState("")
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    if (!isLoaded) return

    const verifyAdmin = async () => {
      try {
        const res = await fetch("/api/admin", { cache: "no-store" })
        if (res.ok) {
          setIsAdmin(true)
        } else {
          setIsAdmin(false)
        }
      } catch {
        setIsAdmin(false)
      } finally {
        setAuthChecked(true)
      }
    }

    verifyAdmin()
  }, [isLoaded, user])

  useEffect(() => {
    if (!isAdmin) return

    GUIDE_SLUGS.forEach(async ({ slug }) => {
      try {
        const res = await fetch(`/api/guides/${slug}`)
        if (!res.ok) return
        const data = await res.json()
        if (data?.guide?.url) {
          setGuideUrls(prev => ({ ...prev, [slug]: data.guide.url }))
        }
      } catch {
        // ignore
      }
    })
  }, [isAdmin])

  const handleUpload = async (slug) => {
    const file = guideFiles[slug]
    if (!file) {
      setStatus("Select a PDF file before uploading.")
      return
    }

    setLoading(true)
    setStatus("")
    try {
      const formData = new FormData()
      formData.append("slug", slug)
      formData.append("guidePdf", file)

      const res = await fetch("/api/admin/guides", {
        method: "POST",
        body: formData,
      })

      const data = await res.json()
      if (!res.ok) {
        setStatus(data.error || "Upload failed")
      } else {
        setGuideUrls(prev => ({ ...prev, [slug]: data.guide.url }))
        setStatus("PDF uploaded successfully.")
      }
    } catch (err) {
      setStatus("Upload failed. Please try again.")
    } finally {
      setLoading(false)
    }
  }

  if (!isLoaded || !authChecked) return null
  if (!isAdmin) {
    return (
      <div className="min-h-screen bg-slate-50 py-16 px-4">
        <div className="mx-auto max-w-3xl rounded-3xl border border-slate-200 bg-white p-10 text-slate-900 shadow-sm">
          <h1 className="text-3xl font-semibold mb-4">Admin guides</h1>
          <p className="text-slate-600">You must be signed in as an admin to use this page.</p>
          <Link href="/admin" className="mt-6 inline-flex rounded-full bg-slate-900 px-5 py-3 text-white hover:bg-slate-800 transition">
            Back to Dashboard
          </Link>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-slate-50 py-16 px-4">
      <div className="mx-auto max-w-6xl">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between mb-10">
          <div>
            <h1 className="text-3xl font-semibold text-slate-900">Guide PDF Uploads</h1>
            <p className="mt-2 text-slate-600 max-w-2xl">Upload or replace the Modern Dance and Theatre Play guide PDFs here. Once uploaded, the guide pages will display the PDF preview automatically.</p>
          </div>
          <Link href="/admin" className="inline-flex items-center justify-center rounded-full border border-slate-300 bg-white px-5 py-3 text-sm font-semibold text-slate-900 hover:bg-slate-50 transition">
            Back to Admin Dashboard
          </Link>
        </div>

        {GUIDE_SLUGS.map(({ slug, label }) => (
          <div key={slug} className="mb-8 rounded-3xl border border-slate-200 bg-white p-8 shadow-sm">
            <h2 className="text-2xl font-semibold text-slate-900 mb-4">{label} Guide</h2>
            <div className="grid gap-4 sm:grid-cols-2 items-end">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-2">Upload PDF</label>
                <input
                  type="file"
                  accept="application/pdf"
                  onChange={(e) => setGuideFiles(prev => ({ ...prev, [slug]: e.target.files?.[0] || null }))}
                  className="block w-full text-sm text-slate-600 file:mr-4 file:py-2 file:px-4 file:rounded-full file:border-0 file:bg-slate-100 file:text-slate-700 hover:file:bg-slate-200"
                />
              </div>
              <div className="flex flex-col gap-3">
                <button
                  onClick={() => handleUpload(slug)}
                  disabled={loading}
                  className="inline-flex items-center justify-center rounded-full bg-violet-600 px-6 py-3 text-sm font-semibold text-white hover:bg-violet-500 transition disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {loading ? "Uploading…" : "Upload PDF"}
                </button>
                {guideUrls[slug] ? (
                  <a href={guideUrls[slug]} target="_blank" rel="noreferrer" className="text-sm text-violet-600 hover:underline">
                    View current PDF
                  </a>
                ) : (
                  <p className="text-sm text-slate-500">No PDF uploaded yet.</p>
                )}
              </div>
            </div>
          </div>
        ))}

        {status ? (
          <div className="rounded-3xl border border-slate-200 bg-slate-50 p-4 text-sm text-slate-700">{status}</div>
        ) : null}
      </div>
    </div>
  )
}
