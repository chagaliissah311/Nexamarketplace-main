'use client'

import { useCallback, useEffect, useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import toast from "react-hot-toast"
import { FileText, Download, Trash2, Clock, CheckCircle, XCircle, Flag, Upload } from "lucide-react"

export default function ContributorContributionsPage() {
  const router = useRouter()
  const [contributions, setContributions] = useState([])
  const [loading, setLoading] = useState(true)
  const [actionId, setActionId] = useState(null)

  const loadContributions = useCallback(async () => {
    try {
      const res = await fetch("/api/contributor/contributions", { cache: "no-store" })
      const data = await res.json()
      if (res.ok) {
        setContributions(data.items || [])
      }
    } catch (err) {
      console.error("Failed to load contributions:", err)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadContributions()
  }, [loadContributions])

  const handleDelete = async (id) => {
    if (!confirm("Archive this contribution?")) return
    setActionId(id)
    try {
      const res = await fetch(`/api/contributor/contributions/${id}`, { method: "DELETE" })
      if (res.ok) {
        toast.success("Contribution archived")
        setContributions((prev) => prev.filter((c) => c.id !== id))
      } else {
        toast.error("Failed to archive")
      }
    } catch (err) {
      toast.error("Something went wrong")
    } finally {
      setActionId(null)
    }
  }

  const getStatusBadge = (status) => {
    const styles = {
      PENDING: "bg-amber-50 text-amber-700 border-amber-200",
      APPROVED: "bg-green-50 text-green-700 border-green-200",
      REJECTED: "bg-red-50 text-red-700 border-red-200",
      ARCHIVED: "bg-slate-50 text-slate-700 border-slate-200",
      FLAGGED: "bg-orange-50 text-orange-700 border-orange-200",
    }
    const icons = {
      PENDING: Clock,
      APPROVED: CheckCircle,
      REJECTED: XCircle,
      ARCHIVED: null,
      FLAGGED: Flag,
    }
    const Icon = icons[status]
    return (
      <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium border ${styles[status] || styles.PENDING}`}>
        {Icon && <Icon size={12} />}
        {status}
      </span>
    )
  }

  if (loading) return <div className="flex items-center justify-center py-20">Loading...</div>

  return (
    <div className="max-w-6xl">
      <div className="flex items-center justify-between mb-8">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">My Contributions</h1>
          <p className="text-slate-600 mt-1 text-sm">Manage your uploaded study materials</p>
        </div>
        <Link href="/contributor/upload" className="inline-flex items-center gap-2 bg-indigo-600 text-white px-5 py-2.5 rounded-xl font-bold text-sm hover:bg-indigo-700 transition">
          + New Upload
        </Link>
      </div>

      {contributions.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center">
          <FileText className="w-12 h-12 text-slate-400 mx-auto mb-4" />
          <p className="text-slate-600 mb-4">No contributions yet</p>
          <Link href="/contributor/upload" className="text-indigo-600 font-medium text-sm hover:underline">Upload your first material</Link>
        </div>
      ) : (
        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left text-slate-600">
              <thead className="bg-slate-50 text-slate-700 text-xs uppercase tracking-wider">
                <tr>
                  <th className="px-4 py-3">Title</th>
                  <th className="px-4 py-3">Course</th>
                  <th className="px-4 py-3">Version</th>
                  <th className="px-4 py-3">Downloads</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {contributions.map((c) => (
                  <tr key={c.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3">
                      <div>
                        <p className="font-medium text-slate-900 line-clamp-1">{c.title}</p>
                        <p className="text-xs text-slate-500">{c.fileName}</p>
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <p className="text-xs">{c.courseCode || "—"}</p>
                      <p className="text-xs text-slate-500">{c.courseName || "—"}</p>
                    </td>
                    <td className="px-4 py-3 text-xs">v{c.currentVersion}</td>
                    <td className="px-4 py-3">
                      <span className="inline-flex items-center gap-1">
                        <Download size={12} /> {c.downloads}
                      </span>
                    </td>
                    <td className="px-4 py-3">{getStatusBadge(c.status)}</td>
                    <td className="px-4 py-3 text-right">
                      <div className="flex items-center justify-end gap-2">
                        {c.status === "APPROVED" && (
                          <Link href={`/contributor/contributions/${c.id}/version`} className="p-1.5 hover:bg-slate-100 rounded" title="Upload new version">
                            <Upload size={14} />
                          </Link>
                        )}
                        <button
                          onClick={() => handleDelete(c.id)}
                          disabled={actionId === c.id}
                          className="p-1.5 hover:bg-red-50 text-red-600 rounded"
                          title="Archive"
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  )
}
