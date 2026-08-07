'use client'

import { useEffect, useState, useCallback } from "react"
import clientLogger from '@/lib/clientLogger'
import toast from "react-hot-toast"
import Loading from "@/components/Loading"

export default function AdminVotes() {
  const [votes, setVotes] = useState([])
  const [loading, setLoading] = useState(true)
  const [refunding, setRefunding] = useState({})
  const [filterStatus, setFilterStatus] = useState("")
  const [page, setPage] = useState(1)
  const [total, setTotal] = useState(0)
  const limit = 20

  const fetchVotes = useCallback(async () => {
    setLoading(true)
    try {
      const url = `/api/admin/votes/export?page=${page}&limit=${limit}&format=json${filterStatus ? `&paymentStatus=${encodeURIComponent(filterStatus)}` : ""}`
      const res = await fetch(url)
      const text = await res.text()
      let data
      try { data = JSON.parse(text) } catch { data = {} }
      setVotes(data.votes || [])
      setTotal(data.total || 0)
    } catch (error) {
      clientLogger.error("Votes fetch error:", error)
    } finally {
      setLoading(false)
    }
  }, [page, filterStatus])

  useEffect(() => { fetchVotes() }, [fetchVotes])

  const handleRefund = async (voteId) => {
    const reason = prompt("Refund reason (optional):")
    if (reason === null) return

    setRefunding((prev) => ({ ...prev, [voteId]: true }))
    try {
      const res = await fetch("/api/admin/votes/refund", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ voteId, reason: reason || undefined }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || "Refund failed")
      toast.success("Vote refunded successfully")
      fetchVotes()
    } catch (err) {
      toast.error(err.message || "Refund failed")
    } finally {
      setRefunding((prev) => ({ ...prev, [voteId]: false }))
    }
  }

  const totalPages = Math.max(1, Math.ceil(total / limit))

  return (
    <div className="text-slate-500 mb-28">
      <h1 className="text-2xl">
        Manage <span className="text-slate-800 font-medium">Votes</span>
      </h1>

      <div className="mt-6 flex flex-wrap items-center gap-3">
        <label className="text-sm font-medium text-slate-600">Status filter:</label>
        <select
          value={filterStatus}
          onChange={(e) => { setFilterStatus(e.target.value); setPage(1) }}
          className="border border-slate-300 rounded-md px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-green-500"
        >
          <option value="">All</option>
          <option value="PENDING">Pending</option>
          <option value="COMPLETED">Completed</option>
          <option value="REFUNDED">Refunded</option>
          <option value="FAILED">Failed</option>
          <option value="EXPIRED">Expired</option>
        </select>
        <span className="text-sm text-slate-400">{total} vote(s)</span>
      </div>

      {loading ? (
        <Loading />
      ) : votes.length === 0 ? (
        <div className="flex items-center justify-center h-60">
          <p className="text-3xl text-slate-400 font-medium">No votes found</p>
        </div>
      ) : (
        <div className="overflow-x-auto mt-4">
          <table className="w-full border-collapse">
            <thead>
              <tr className="bg-slate-50 text-left text-sm text-slate-500">
                <th className="p-3 border-b border-slate-200">Vote ID</th>
                <th className="p-3 border-b border-slate-200">User</th>
                <th className="p-3 border-b border-slate-200">Option</th>
                <th className="p-3 border-b border-slate-200 text-right">Votes</th>
                <th className="p-3 border-b border-slate-200 text-right">Amount</th>
                <th className="p-3 border-b border-slate-200 text-center">Status</th>
                <th className="p-3 border-b border-slate-200">Phone</th>
                <th className="p-3 border-b border-slate-200">Date</th>
                <th className="p-3 border-b border-slate-200 text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {votes.map((v) => (
                <tr key={v.id} className="hover:bg-slate-50">
                  <td className="p-3 border-b border-slate-100 font-mono text-xs">{v.id}</td>
                  <td className="p-3 border-b border-slate-100 text-sm">{v.user?.name || v.user?.email || v.userId}</td>
                  <td className="p-3 border-b border-slate-100 text-sm">{v.option?.name || v.optionId}</td>
                  <td className="p-3 border-b border-slate-100 text-right font-mono text-sm">{v.voteCount}</td>
                  <td className="p-3 border-b border-slate-100 text-right font-mono text-sm">
                    KES {(Number(v.totalPrice || 0) / 100).toLocaleString()}
                  </td>
                  <td className="p-3 border-b border-slate-100 text-center">
                    <span className={`inline-block px-2 py-0.5 rounded text-xs ${
                      v.paymentStatus === "COMPLETED" ? "bg-green-100 text-green-700" :
                      v.paymentStatus === "PENDING" ? "bg-yellow-100 text-yellow-700" :
                      v.paymentStatus === "REFUNDED" ? "bg-purple-100 text-purple-700" :
                      "bg-red-100 text-red-700"
                    }`}>
                      {v.paymentStatus}
                    </span>
                  </td>
                  <td className="p-3 border-b border-slate-100 text-sm font-mono">{v.phoneNumber || "-"}</td>
                  <td className="p-3 border-b border-slate-100 text-sm">{new Date(v.createdAt).toLocaleDateString()}</td>
                  <td className="p-3 border-b border-slate-100 text-right">
                    {v.paymentStatus !== "REFUNDED" && (
                      <button
                        onClick={() => handleRefund(v.id)}
                        disabled={refunding[v.id]}
                        className="text-xs px-3 py-1.5 bg-purple-50 text-purple-700 rounded hover:bg-purple-100 transition disabled:opacity-50"
                      >
                        {refunding[v.id] ? "Refunding..." : "Refund"}
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {totalPages > 1 && (
        <div className="mt-6 flex items-center justify-between">
          <button
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            disabled={page === 1}
            className="px-4 py-2 border border-slate-300 rounded-md disabled:opacity-50 hover:bg-slate-50"
          >
            Previous
          </button>
          <span className="text-sm text-slate-500">Page {page} of {totalPages}</span>
          <button
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            disabled={page === totalPages}
            className="px-4 py-2 border border-slate-300 rounded-md disabled:opacity-50 hover:bg-slate-50"
          >
            Next
          </button>
        </div>
      )}
    </div>
  )
}
