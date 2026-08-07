'use client'
import { useEffect, useState } from "react"
import toast from "react-hot-toast"
import Loading from "@/components/Loading"
import { format } from "date-fns"

const STATUS_COLORS = {
  OPEN: "bg-amber-100 text-amber-700",
  VENDOR_RESPONSE: "bg-blue-100 text-blue-700",
  ARBITRATION: "bg-purple-100 text-purple-700",
  RESOLVED_BUYER: "bg-green-100 text-green-700",
  RESOLVED_VENDOR: "bg-green-100 text-green-700",
  CANCELLED: "bg-gray-100 text-gray-700",
}

export default function AdminDisputes() {
  const [disputes, setDisputes] = useState([])
  const [loading, setLoading] = useState(true)
  const [resolution, setResolution] = useState({ id: "", text: "" })

  const fetchDisputes = async () => {
    setLoading(true)
    try {
      const res = await fetch("/api/admin/disputes")
      const data = await res.json()
      setDisputes(data.disputes || [])
    } catch {
      toast.error("Failed to load disputes")
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    fetchDisputes()
  }, [])

  const resolveDispute = async (disputeId, resolutionStatus) => {
    if (!resolution.text) {
      toast.error("Please enter a resolution note")
      return
    }
    try {
      const body = {
        disputeId,
        status: resolutionStatus,
        resolution: resolution.text,
      }
      const res = await fetch("/api/admin/disputes", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      })
      if (res.ok) {
        toast.success("Dispute updated")
        setResolution({ id: "", text: "" })
        fetchDisputes()
      } else {
        const data = await res.json()
        toast.error(data.error || "Action failed")
      }
    } catch {
      toast.error("Network error")
    }
  }

  if (loading) return <Loading />

  return (
    <div className="p-6 max-w-6xl mx-auto">
      <h1 className="text-2xl font-semibold text-slate-800 mb-6">Dispute Resolution Center</h1>
      {disputes.length === 0 ? (
        <div className="bg-white rounded-lg p-6 text-center border border-dashed">
          <p className="text-gray-500">No disputes on the platform yet.</p>
        </div>
      ) : (
        <div className="space-y-4">
          {disputes.map((d) => (
            <div key={d.id} className="bg-white rounded-lg border border-gray-200 shadow-sm p-5">
              <div className="flex justify-between items-start mb-3">
                <div>
                  <span className={`px-2.5 py-1 rounded-full text-xs font-semibold uppercase ${STATUS_COLORS[d.status]}`}>
                    {d.status.replaceAll("_", " ")}
                  </span>
                  <h3 className="font-semibold text-slate-800 mt-2">
                    Order #{d.order?.id?.slice(-8)} — {d.order?.user?.name || "Unknown"}
                  </h3>
                  <p className="text-xs text-gray-500">Total: Ksh {d.order?.total} | {d.order?.store?.name}</p>
                </div>
                <span className="text-xs text-gray-400 whitespace-nowrap">
                  {d.createdAt ? format(new Date(d.createdAt), "dd MMM yyyy") : ""}
                </span>
              </div>
              <div className="bg-red-50 border border-red-100 rounded p-3 text-sm mb-3">
                <strong>Reason:</strong> {d.reason}
              </div>
              {d.resolution && (
                <div className="bg-green-50 border border-green-100 rounded p-3 text-sm mb-3">
                  <strong>Resolution:</strong> {d.resolution}
                </div>
              )}

              {d.status !== "CANCELLED" && d.status !== "RESOLVED_BUYER" && d.status !== "RESOLVED_VENDOR" && (
                <div className="border-t pt-3 mt-3 flex flex-wrap gap-2 items-center">
                  <input
                    type="text"
                    placeholder="Resolution note..."
                    value={resolution.id === d.id ? resolution.text : ""}
                    onChange={(e) => setResolution({ id: d.id, text: e.target.value })}
                    className="text-sm border border-slate-200 rounded px-3 py-1.5 flex-1 min-w-[200px]"
                  />
                  <button
                    onClick={() => resolveDispute(d.id, "RESOLVED_BUYER")}
                    className="px-3 py-1.5 bg-blue-600 text-white rounded text-xs font-medium"
                  >
                    Favor Buyer (Refund)
                  </button>
                  <button
                    onClick={() => resolveDispute(d.id, "RESOLVED_VENDOR")}
                    className="px-3 py-1.5 bg-green-600 text-white rounded text-xs font-medium"
                  >
                    Favor Vendor (Complete)
                  </button>
                  <button
                    onClick={() => resolveDispute(d.id, "CANCELLED")}
                    className="px-3 py-1.5 bg-gray-200 text-gray-700 rounded text-xs"
                  >
                    Dismiss
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
