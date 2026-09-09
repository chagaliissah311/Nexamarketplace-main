'use client'

import { useState, useEffect } from "react"
import { useRouter } from "next/navigation"
import toast from "react-hot-toast"
import { Upload as UploadIcon, X, FileText } from "lucide-react"
import { useContributor } from "@/components/contributor/ContributorLayout"

export default function ContributorUploadPage() {
  const router = useRouter()
  const { profile } = useContributor()
  const [loading, setLoading] = useState(false)
  const [file, setFile] = useState(null)
  const [preview, setPreview] = useState(null)
  const [formData, setFormData] = useState({
    title: "",
    description: "",
    courseCode: "",
    courseName: "",
    institution: "",
    semester: "",
    year: "",
    price: "",
    isFree: true,
  })

  useEffect(() => {
    if (profile?.institution && !formData.institution) {
      setFormData((prev) => ({ ...prev, institution: prev.institution || profile.institution || "" }))
    }
  }, [profile?.institution, formData.institution])

  const handleFileChange = (e) => {
    const selected = e.target.files?.[0]
    if (!selected) return
    if (selected.type !== "application/pdf" && !/\.pdf$/i.test(selected.name)) {
      toast.error("Only PDF files are allowed")
      return
    }
    if (selected.size > 15 * 1024 * 1024) {
      toast.error("File too large (max 15MB)")
      return
    }
    setFile(selected)
    setPreview(selected.name)
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (!file) {
      toast.error("Please select a PDF file")
      return
    }

    setLoading(true)
    try {
      const data = new FormData()
      data.append("file", file)
      Object.entries(formData).forEach(([key, value]) => data.append(key, String(value)))

      const res = await fetch("/api/contributor/contributions", {
        method: "POST",
        body: data,
      })

      const result = await res.json()
      if (res.ok) {
        toast.success("Material uploaded! Awaiting moderation.")
        router.push("/contributor/contributions")
      } else {
        toast.error(result.error || "Upload failed")
      }
    } catch (err) {
      toast.error("Something went wrong")
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="max-w-3xl">
      <div className="mb-8">
        <h1 className="text-2xl font-bold text-slate-900">Upload Study Material</h1>
        <p className="text-slate-600 mt-1 text-sm">Upload verified PDFs. They will be reviewed before going live.</p>
      </div>

      <form onSubmit={handleSubmit} className="bg-white rounded-2xl border border-slate-200 p-6 sm:p-8 space-y-5">
        <div>
          <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-1">Title *</label>
          <input
            type="text"
            required
            value={formData.title}
            onChange={(e) => setFormData({ ...formData, title: e.target.value })}
            placeholder="e.g. CAT 1 Revision Notes - BIT 212"
            className="w-full rounded-xl border border-slate-200 px-4 py-2.5 text-sm"
          />
        </div>

        <div>
          <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-1">Description</label>
          <textarea
            value={formData.description}
            onChange={(e) => setFormData({ ...formData, description: e.target.value })}
            rows={3}
            placeholder="Brief summary of the content..."
            className="w-full rounded-xl border border-slate-200 px-4 py-2.5 text-sm"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-1">Course Code</label>
            <input
              type="text"
              value={formData.courseCode}
              onChange={(e) => setFormData({ ...formData, courseCode: e.target.value })}
              placeholder="BIT 212"
              className="w-full rounded-xl border border-slate-200 px-4 py-2.5 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-1">Course Name</label>
            <input
              type="text"
              value={formData.courseName}
              onChange={(e) => setFormData({ ...formData, courseName: e.target.value })}
              placeholder="Data Structures"
              className="w-full rounded-xl border border-slate-200 px-4 py-2.5 text-sm"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-1">Semester / Year</label>
            <input
              type="text"
              value={formData.semester}
              onChange={(e) => setFormData({ ...formData, semester: e.target.value })}
              placeholder="Year 2, Sem 1"
              className="w-full rounded-xl border border-slate-200 px-4 py-2.5 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-1">Academic Year</label>
            <input
              type="text"
              value={formData.year}
              onChange={(e) => setFormData({ ...formData, year: e.target.value })}
              placeholder="2024"
              className="w-full rounded-xl border border-slate-200 px-4 py-2.5 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-1">Institution</label>
            <input
              type="text"
              value={formData.institution}
              readOnly
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm text-slate-600"
            />
            <p className="mt-1 text-xs text-slate-500">Materials are published under the institution verified on your contributor profile.</p>
          </div>
        </div>

        <div>
          <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">PDF File *</label>
          <div
            onClick={() => document.getElementById("file-upload").click()}
            className="border-2 border-dashed border-slate-300 rounded-xl p-8 text-center cursor-pointer hover:border-indigo-400 transition"
          >
            {preview ? (
              <div className="flex items-center justify-center gap-3">
                <FileText className="w-8 h-8 text-indigo-600" />
                <div className="text-left">
                  <p className="text-sm font-medium text-slate-900">{preview}</p>
                  <p className="text-xs text-slate-500">Click to change</p>
                </div>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation()
                    setFile(null)
                    setPreview(null)
                  }}
                  className="p-1 hover:bg-slate-100 rounded"
                >
                  <X size={16} />
                </button>
              </div>
            ) : (
              <div>
                <UploadIcon className="w-10 h-10 text-slate-400 mx-auto mb-2" />
                <p className="text-sm text-slate-600">Click to upload or drag and drop</p>
                <p className="text-xs text-slate-400 mt-1">PDF only, max 15MB</p>
              </div>
            )}
            <input
              id="file-upload"
              type="file"
              accept=".pdf,application/pdf"
              onChange={handleFileChange}
              className="hidden"
            />
          </div>
        </div>

        <div className="flex items-center gap-2">
          <input
            type="checkbox"
            id="isFree"
            checked={formData.isFree}
            onChange={(e) => setFormData({ ...formData, isFree: e.target.checked })}
            className="rounded border-slate-300"
          />
          <label htmlFor="isFree" className="text-sm text-slate-700">Free download (no payment required)</label>
        </div>

        {!formData.isFree && (
          <div>
            <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-1">Price (Ksh)</label>
            <input
              type="number"
              value={formData.price}
              onChange={(e) => setFormData({ ...formData, price: e.target.value })}
              placeholder="50"
              min="0"
              className="w-full rounded-xl border border-slate-200 px-4 py-2.5 text-sm"
            />
          </div>
        )}

        <button
          type="submit"
          disabled={loading || !file}
          className="w-full bg-indigo-600 text-white text-sm font-bold py-3 rounded-xl hover:bg-indigo-700 disabled:opacity-50 transition"
        >
          {loading ? "Uploading..." : "Upload Material"}
        </button>
      </form>
    </div>
  )
}
