'use client'
import { useEffect, useState } from "react"
import toast from "react-hot-toast"
import Loading from "@/components/Loading"
import { format } from "date-fns"

const STATUS_COLORS = {
  PENDING: "bg-amber-100 text-amber-700",
  PROCESSING: "bg-blue-100 text-blue-700",
  COMPLETED: "bg-green-100 text-green-700",
  FAILED: "bg-red-100 text-red-700",
  CANCELLED: "bg-gray-100 text-gray-700",
}

export default function AdminPayouts() {
  const [withdrawals, setWithdrawals] = useState([])
  const [loading, setLoading] = useState(true)
  const [processingId, setProcessingId] = useState(null)
  const [actionForm, setActionForm] = useState({ id: null, fee: "", receipt: "", reason: "" })

  const fetchWithdrawals = async () => {
    setLoading(true)
    try {
      const res = await fetch("/api/admin/payouts")
      const data = await res.json()
      setWithdrawals(data.withdrawals || [])
    } catch {
      toast.error("Failed to load payouts")
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    fetchWithdrawals()
  }, [])

  const handleAction = async (action) => {
    if (!actionForm.id) return
    setProcessingId(actionForm.id)
    try {
      const body = {
        withdrawalId: actionForm.id,
        action,
        fee: actionForm.fee ? parseFloat(actionForm.fee) : 0,
        ...(action === "APPROVE" ? { mpesaReceipt: actionForm.receipt } : {}),
        ...(action === "REJECT" ? { failureReason: actionForm.reason } : {}),
      }
      const res = await fetch("/api/admin/payouts", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      })
      if (res.ok) {
        toast.success(action === "APPROVE" ? "Payout approved" : "Payout rejected")
        setActionForm({ id: null, fee: "", receipt: "", reason: "" })
        fetchWithdrawals()
      } else {
        const data = await res.json()
        toast.error(data.error || "Action failed")
      }
    } catch {
      toast.error("Network error")
    } finally {
      setProcessingId(null)
    }
  }

  if (loading) return <Loading />

  return (
    <div className="p-6 max-w-6xl mx-auto">
      <h1 className="text-2xl font-semibold text-slate-800 mb-6">Vendor Payouts & Withdrawals</h1>
      {withdrawals.length === 0 ? (
        <div className="bg-white rounded-lg p-6 text-center border border-dashed">
          <p className="text-gray-500">No withdrawal requests yet.</p>
        </div>
      ) : (
        <div className="overflow-x-auto bg-white rounded-lg shadow border border-gray-200">
          <table className="w-full text-sm text-left text-gray-600">
            <thead className="bg-gray-50 text-gray-700 text-xs uppercase tracking-wider border-b">
              <tr>
                <th className="px-4 py-3">Vendor</th>
                <th className="px-4 py-3">Amount (Ksh)</th>
                <th className="px-4 py-3">Phone</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Payout</th>
                <th className="px-4 py-3">Date</th>
                <th className="px-4 py-3">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {withdrawals.map((w) => (
                <tr key={w.id} className="hover:bg-slate-50/80">
                  <td className="px-4 py-3">
                    <p className="font-medium text-slate-800">{w.user?.name || "Unknown"}</p>
                    <p className="text-xs text-gray-400">{w.user?.email}</p>
                  </td>
                  <td className="px-4 py-3 font-semibold">{w.amount.toLocaleString()}</td>
                  <td className="px-4 py-3">{w.phoneNumber}</td>
                  <td className="px-4 py-3">
                    <span className={`px-2.5 py-1 rounded-full text-xs font-semibold uppercase ${STATUS_COLORS[w.status] || "bg-gray-100"}`}>
                      {w.status}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    {w.payouts && w.payouts.length > 0 ? (
                      <span className={`px-2 py-1 rounded text-xs font-semibold ${STATUS_COLORS[w.payouts[0].status] || "bg-gray-100"}`}>
                        {w.payouts[0].status}
                      </span>
                    ) : (
                      <span className="text-gray-400 text-xs">—</span>
                    )}
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap">
                    {w.createdAt ? format(new Date(w.createdAt), "dd MMM yyyy") : "—"}
                  </td>
                  <td className="px-4 py-3">
                    {w.status === "PENDING" && (
                      <div className="flex gap-2 items-center">
                        <input
                          type="text"
                          placeholder="M-Pesa receipt"
                          value={actionForm.id === w.id ? actionForm.receipt : ""}
                          onChange={(e) => setActionForm({ ...actionForm, id: w.id, receipt: e.target.value })}
                          className="text-xs border border-slate-200 rounded px-2 py-1 w-28"
                        />
                        <input
                          type="number"
                          placeholder="Fee"
                          value={actionForm.id === w.id ? actionForm.fee : ""}
                          onChange={(e) => setActionForm({ ...actionForm, id: w.id, fee: e.target.value })}
                          className="text-xs border border-slate-200 rounded px-2 py-1 w-16"
                        />
                        <button
                          onClick={() => handleAction("APPROVE")}
                          disabled={processingId === w.id}
                          className="px-2 py-1 bg-green-600 text-white rounded text-xs disabled:opacity-50"
                        >
                          Pay
                        </button>
                        <button
                          onClick={() => setActionForm({ ...actionForm, id: w.id })}
                          className="px-2 py-1 bg-red-50 text-red-700 border border-red-200 rounded text-xs"
                        >
                          Reject
                        </button>
                      </div>
                    )}
                    {actionForm.id === w.id && w.status === "PENDING" && (
                      <div className="mt-2 flex gap-2">
                        <input
                          type="text"
                          placeholder="Rejection reason"
                          value={actionForm.reason}
                          onChange={(e) => setActionForm({ ...actionForm, reason: e.target.value })}
                          className="text-xs border border-red-200 rounded px-2 py-1 w-40"
                        />
                        <button
                          onClick={() => handleAction("REJECT")}
                          disabled={processingId === w.id}
                          className="px-2 py-1 bg-red-600 text-white rounded text-xs disabled:opacity-50"
                        >
                          Confirm Reject
                        </button>
                        <button
                          onClick={() => setActionForm({ id: null, fee: "", receipt: "", reason: "" })}
                          className="px-2 py-1 bg-gray-100 text-gray-700 rounded text-xs"
                        >
                          Cancel
                        </button>
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
