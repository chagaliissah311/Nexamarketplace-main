'use client'

import { useState } from "react"
import toast from "react-hot-toast"
import { Wallet, TrendingUp } from "lucide-react"

export default function ContributorPayoutsPage() {
  const [requestedAmount, setRequestedAmount] = useState("")
  const [loading, setLoading] = useState(false)
  const balance = 0

  const handleRequestPayout = async (e) => {
    e.preventDefault()
    const amount = parseFloat(requestedAmount)
    if (!amount || amount <= 0) {
      toast.error("Enter a valid amount")
      return
    }

    setLoading(true)
    try {
      const res = await fetch("/api/contributor/payouts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ amount }),
      })
      const data = await res.json()
      if (res.ok) {
        toast.success("Payout requested successfully")
        setRequestedAmount("")
      } else {
        toast.error(data.error || "Payout failed")
      }
    } catch (err) {
      toast.error("Something went wrong")
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="max-w-2xl">
      <div className="mb-8">
        <h1 className="text-2xl font-bold text-slate-900">Payouts</h1>
        <p className="text-slate-600 mt-1 text-sm">Request withdrawals from your contributor earnings.</p>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 p-6 sm:p-8 space-y-6">
        <div className="flex items-center gap-3">
          <Wallet className="w-6 h-6 text-indigo-600" />
          <div>
            <p className="text-sm text-slate-500">Available Balance</p>
            <p className="text-3xl font-bold text-slate-900">Ksh {balance.toLocaleString()}</p>
          </div>
        </div>

        <form onSubmit={handleRequestPayout} className="space-y-4">
          <div>
            <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-1">Request Amount (Ksh)</label>
            <input
              type="number"
              required
              value={requestedAmount}
              onChange={(e) => setRequestedAmount(e.target.value)}
              placeholder="1000"
              min="1"
              max={balance}
              className="w-full rounded-xl border border-slate-200 px-4 py-2.5 text-sm"
            />
          </div>

          <div className="flex items-center gap-2 text-xs text-slate-500">
            <TrendingUp size={14} />
            <span>Payouts are processed via M-Pesa. Minimum payout: Ksh 100. Fee: Ksh 50.</span>
          </div>

          <button
            type="submit"
            disabled={loading || !requestedAmount}
            className="w-full bg-indigo-600 text-white text-sm font-bold py-3 rounded-xl hover:bg-indigo-700 disabled:opacity-50 transition"
          >
            {loading ? "Processing..." : "Request Payout"}
          </button>
        </form>
      </div>
    </div>
  )
}
