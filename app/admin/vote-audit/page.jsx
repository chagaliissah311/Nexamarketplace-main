'use client'

import { useEffect, useState, useCallback } from "react"
import clientLogger from '@/lib/clientLogger'
import Loading from "@/components/Loading"

export default function AdminVoteAudit() {
  const [logs, setLogs] = useState([])
  const [loading, setLoading] = useState(true)
  const [filter, setFilter] = useState({})

  const fetchLogs = useCallback(async () => {
    setLoading(true)
    try {
      const params = new URLSearchParams()
      Object.entries(filter).forEach(([k, v]) => { if (v) params.set(k, v); })
      const res = await fetch(`/api/admin/votes/audit-log?${params.toString()}`)
      const data = await res.json()
      if (data.success) setLogs(data.logs || [])
    } catch (error) {
      clientLogger.error("Audit log fetch error:", error)
    } finally {
      setLoading(false)
    }
  }, [filter])

  useEffect(() => { fetchLogs() }, [fetchLogs])

  return (
    <div className="text-slate-500 mb-28">
      <h1 className="text-2xl">
        Vote <span className="text-slate-800 font-medium">Audit Log</span>
      </h1>

      <div className="mt-6 flex flex-wrap gap-3">
        <input value={filter.userId || ""} onChange={(e) => setFilter({ ...filter, userId: e.target.value })} placeholder="User ID" className="border rounded px-3 py-1.5 text-sm" />
        <input value={filter.optionId || ""} onChange={(e) => setFilter({ ...filter, optionId: e.target.value })} placeholder="Option ID" className="border rounded px-3 py-1.5 text-sm" />
        <input value={filter.paymentStatus || ""} onChange={(e) => setFilter({ ...filter, paymentStatus: e.target.value })} placeholder="Payment Status" className="border rounded px-3 py-1.5 text-sm" />
        <button onClick={fetchLogs} className="px-4 py-1.5 bg-slate-800 text-white rounded text-sm">Apply</button>
      </div>

      {loading ? (
        <Loading />
      ) : logs.length === 0 ? (
        <div className="flex items-center justify-center h-60">
          <p className="text-3xl text-slate-400 font-medium">No audit logs found</p>
        </div>
      ) : (
        <div className="overflow-x-auto mt-4">
          <table className="w-full border-collapse">
            <thead>
              <tr className="bg-slate-50 text-left text-sm text-slate-500">
                <th className="p-3 border-b border-slate-200">Time</th>
                <th className="p-3 border-b border-slate-200">User</th>
                <th className="p-3 border-b border-slate-200">Option</th>
                <th className="p-3 border-b border-slate-200">Action</th>
                <th className="p-3 border-b border-slate-200">Status</th>
                <th className="p-3 border-b border-slate-200">Phone</th>
                <th className="p-3 border-b border-slate-200">IP</th>
              </tr>
            </thead>
            <tbody>
              {logs.map((log) => (
                <tr key={log.id} className="hover:bg-slate-50">
                  <td className="p-3 border-b border-slate-100 text-sm">{new Date(log.createdAt).toLocaleString()}</td>
                  <td className="p-3 border-b border-slate-100 text-sm font-mono">{log.userId}</td>
                  <td className="p-3 border-b border-slate-100 text-sm">{log.optionId}</td>
                  <td className="p-3 border-b border-slate-100 text-sm">{log.action}</td>
                  <td className="p-3 border-b border-slate-100 text-sm">{log.paymentStatus || "-"}</td>
                  <td className="p-3 border-b border-slate-100 text-sm">{log.phoneNumber || "-"}</td>
                  <td className="p-3 border-b border-slate-100 text-sm">{log.ipAddress || "-"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
