'use client'

import { useEffect, useState } from "react"
import clientLogger from '@/lib/clientLogger'
import Loading from "@/components/Loading"

export default function AdminVoteRevenue() {
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    fetch("/api/admin/votes/revenue")
      .then((r) => r.json())
      .then((res) => { if (res.success) setData(res.data); })
      .catch((err) => clientLogger.error("Revenue fetch error:", err))
      .finally(() => setLoading(false))
  }, [])

  if (loading) return <Loading />
  if (!data) return <p className="text-slate-400">Failed to load revenue data.</p>

  return (
    <div className="text-slate-500 mb-28">
      <h1 className="text-2xl">
        Voting <span className="text-slate-800 font-medium">Revenue Dashboard</span>
      </h1>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mt-6">
        <div className="bg-white border border-slate-200 rounded-lg shadow-sm p-6">
          <div className="text-sm text-slate-500">Total Revenue</div>
          <div className="text-3xl font-bold text-green-600">KES {(data.totalRevenue / 100).toLocaleString()}</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg shadow-sm p-6">
          <div className="text-sm text-slate-500">Total Votes</div>
          <div className="text-3xl font-bold text-slate-800">{data.totalVotes.toLocaleString()}</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg shadow-sm p-6">
          <div className="text-sm text-slate-500">Avg. per Vote</div>
          <div className="text-3xl font-bold text-slate-800">KES {data.totalVotes > 0 ? (data.totalRevenue / data.totalVotes / 100).toFixed(2) : "0.00"}</div>
        </div>
      </div>

      <div className="mt-8 bg-white border border-slate-200 rounded-lg shadow-sm p-6">
        <h2 className="font-semibold text-slate-700 mb-4">Revenue by Category</h2>
        <div className="space-y-3">
          {data.categoryRevenue.map((cat) => (
            <div key={cat.category} className="flex items-center justify-between">
              <div>
                <div className="font-medium">{cat.category.replace(/_/g, " ")}</div>
                <div className="text-xs text-slate-400">{cat.totalVotes.toLocaleString()} votes</div>
              </div>
              <div className="text-right">
                <div className="font-bold">KES {(cat.totalRevenue / 100).toLocaleString()}</div>
                <div className="text-xs text-slate-400">{data.totalRevenue > 0 ? ((cat.totalRevenue / data.totalRevenue) * 100).toFixed(1) : 0}%</div>
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="mt-8 bg-white border border-slate-200 rounded-lg shadow-sm p-6">
        <h2 className="font-semibold text-slate-700 mb-4">Top Nominees by Revenue</h2>
        <div className="space-y-3">
          {data.topNominees.map((nom) => (
            <div key={nom.id} className="flex items-center justify-between">
              <div>
                <div className="font-medium">{nom.name}</div>
                <div className="text-xs text-slate-400">{nom.category.replace(/_/g, " ")}</div>
              </div>
              <div className="text-right">
                <div className="font-bold">KES {(nom.totalRevenue / 100).toLocaleString()}</div>
                <div className="text-xs text-slate-400">{nom.voteCount.toLocaleString()} votes</div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
