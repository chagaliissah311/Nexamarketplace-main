'use client'
import { useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import toast from "react-hot-toast"
import Loading from "@/components/Loading"
import { Wallet } from "lucide-react"

export default function VendorWithdrawals() {
  const router = useRouter()
  const [loading, setLoading] = useState(true)
  const [balance, setBalance] = useState(null)
  const [withdrawals, setWithdrawals] = useState([])
  const [submitting, setSubmitting] = useState(false)
  const [form, setForm] = useState({ amount: "", phoneNumber: "", note: "" })

  const fetchData = async () => {
    setLoading(true)
    try {
      const [balanceRes, withdrawalsRes] = await Promise.all([
        fetch("/api/store/profile").then(async response => {
          const data = await response.json()
          if (!response.ok) throw new Error(data.error || "Failed to load store profile")
          return data
        }),
        fetch("/api/withdrawals").then(async response => {
          const data = await response.json()
          if (!response.ok) throw new Error(data.error || "Failed to load withdrawal requests")
          return data
        }),
      ])
      if (balanceRes.store) {
        setBalance(balanceRes.store.vendorBalance || { balance: 0, heldAmount: 0 })
      }
      setWithdrawals(withdrawalsRes.withdrawals || [])
    } catch (error) {
      toast.error(error.message || "Failed to load payout data")
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    fetchData()
  }, [])

  const requestWithdrawal = async (e) => {
    e.preventDefault()
    if (!form.amount || parseFloat(form.amount) <= 0) {
      toast.error("Enter a valid amount")
      return
    }
    if (parseFloat(form.amount) > (balance?.balance || 0)) {
      toast.error("Amount exceeds available balance")
      return
    }
    setSubmitting(true)
    try {
      const res = await fetch("/api/withdrawals", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          amount: parseFloat(form.amount),
          phoneNumber: form.phoneNumber,
          note: form.note,
        }),
      })
      const data = await res.json().catch(() => ({}))
      if (res.ok) {
        toast.success("Withdrawal request submitted")
        setForm({ amount: "", phoneNumber: "", note: "" })
        fetchData()
      } else {
        toast.error(data.error || "Request failed")
      }
    } catch {
      toast.error("Network error")
    } finally {
      setSubmitting(false)
    }
  }

  if (loading) return <Loading />

  return (
    <div className="min-h-[70vh] mx-4 sm:mx-6">
      <div className="max-w-5xl mx-auto my-6">
        <div className="flex items-center gap-3 mb-6">
          <Wallet className="text-slate-700" size={20} />
          <h1 className="text-xl sm:text-2xl font-semibold text-slate-800">Request Payment</h1>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 sm:gap-6 mb-6 sm:mb-8">
          <div className="bg-white border border-slate-200 rounded-lg p-3 sm:p-5">
            <p className="text-[10px] sm:text-xs text-slate-500 uppercase tracking-wider">Available Balance</p>
            <p className="text-lg sm:text-2xl font-bold text-slate-800 mt-1">Ksh {(balance?.balance || 0).toLocaleString()}</p>
          </div>
          <div className="bg-white border border-slate-200 rounded-lg p-3 sm:p-5">
            <p className="text-[10px] sm:text-xs text-slate-500 uppercase tracking-wider">Held Funds</p>
            <p className="text-lg sm:text-2xl font-bold text-amber-700 mt-1">Ksh {(balance?.heldAmount || 0).toLocaleString()}</p>
          </div>
          <div className="bg-white border border-slate-200 rounded-lg p-3 sm:p-5 col-span-2 sm:col-span-1">
            <p className="text-[10px] sm:text-xs text-slate-500 uppercase tracking-wider">Total Withdrawals</p>
            <p className="text-lg sm:text-2xl font-bold text-slate-800 mt-1">{withdrawals.length}</p>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 sm:gap-6">
          <div className="lg:col-span-1 bg-white border border-slate-200 rounded-lg p-4 sm:p-6">
            <h2 className="text-base sm:text-lg font-semibold text-slate-800 mb-4">New Request</h2>
            <form onSubmit={requestWithdrawal} className="space-y-3 sm:space-y-4">
              <div>
                <label className="block text-xs text-slate-500 mb-1">Amount (Ksh)</label>
                <input
                  type="number"
                  min="1"
                  step="0.01"
                  value={form.amount}
                  onChange={(e) => setForm({ ...form, amount: e.target.value })}
                  className="w-full border border-slate-200 rounded px-3 py-2 text-sm outline-none"
                  placeholder="Enter amount"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-500 mb-1">M-Pesa Phone Number</label>
                <input
                  type="tel"
                  value={form.phoneNumber}
                  onChange={(e) => setForm({ ...form, phoneNumber: e.target.value })}
                  className="w-full border border-slate-200 rounded px-3 py-2 text-sm outline-none"
                  placeholder="2547XXXXXXXX"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-500 mb-1">Note (optional)</label>
                <textarea
                  value={form.note}
                  onChange={(e) => setForm({ ...form, note: e.target.value })}
                  rows={2}
                  className="w-full border border-slate-200 rounded px-3 py-2 text-sm outline-none"
                  placeholder="Optional note"
                />
              </div>
              <button
                type="submit"
                disabled={submitting}
                className="w-full px-4 py-2.5 bg-slate-800 text-white rounded text-sm disabled:opacity-50 hover:bg-slate-900"
              >
                {submitting ? "Submitting..." : "Submit Withdrawal Request"}
              </button>
            </form>
          </div>

          <div className="lg:col-span-2 bg-white border border-slate-200 rounded-lg p-4 sm:p-6">
            <h2 className="text-base sm:text-lg font-semibold text-slate-800 mb-4">Recent Requests</h2>
            {withdrawals.length === 0 ? (
              <p className="text-sm text-slate-500">No withdrawal requests yet.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm text-left">
                  <thead className="bg-slate-50 text-xs uppercase text-slate-600 border-b">
                    <tr>
                      <th className="px-2 sm:px-3 py-2">Amount</th>
                      <th className="px-2 sm:px-3 py-2 hidden sm:table-cell">Phone</th>
                      <th className="px-2 sm:px-3 py-2">Status</th>
                      <th className="px-2 sm:px-3 py-2 hidden md:table-cell">Receipt</th>
                      <th className="px-2 sm:px-3 py-2 hidden md:table-cell">Date</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {withdrawals.map((w) => (
                      <tr key={w.id}>
                        <td className="px-2 sm:px-3 py-2 font-medium text-xs sm:text-sm">Ksh {w.amount.toLocaleString()}</td>
                        <td className="px-2 sm:px-3 py-2 text-xs sm:text-sm hidden sm:table-cell">{w.phoneNumber}</td>
                        <td className="px-2 sm:px-3 py-2 text-xs sm:text-sm">{w.status}</td>
                        <td className="px-2 sm:px-3 py-2 text-xs sm:text-sm hidden md:table-cell">{w.receipt || "—"}</td>
                        <td className="px-2 sm:px-3 py-2 text-xs sm:text-sm hidden md:table-cell">{new Date(w.createdAt).toLocaleDateString()}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
