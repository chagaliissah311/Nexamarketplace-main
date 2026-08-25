'use client'
import PageTitle from "@/components/PageTitle"
import { useEffect, useState } from "react"
import Loading from "@/components/Loading"
import { useRouter } from "next/navigation"
import toast from "react-hot-toast"
import { format } from "date-fns"
import { MessageSquareXIcon, CheckCircle2Icon, ClockIcon, BanIcon } from "lucide-react"

const STATUS_COLORS = {
  OPEN: "bg-amber-100 text-amber-700",
  VENDOR_RESPONSE: "bg-blue-100 text-blue-700",
  ARBITRATION: "bg-purple-100 text-purple-700",
  RESOLVED_BUYER: "bg-green-100 text-green-700",
  RESOLVED_VENDOR: "bg-green-100 text-green-700",
  CANCELLED: "bg-gray-100 text-gray-700",
}

export default function Disputes() {
  const router = useRouter()
  const [disputes, setDisputes] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [actionLoading, setActionLoading] = useState(null)
  const [note, setNote] = useState({ id: '', text: '' })

  const fetchDisputes = async () => {
    setLoading(true)
    setError('')
    try {
      const res = await fetch('/api/disputes', { cache: 'no-store' })
      const text = await res.text()
      if (!res.ok) {
        let message = 'Unable to load disputes'
        try { message = JSON.parse(text).error || message } catch {}
        throw new Error(message)
      }
      const data = JSON.parse(text)
      setDisputes(data.disputes || [])
    } catch (err) {
      setError(err.message || 'Unable to load disputes')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    fetchDisputes()
  }, [])

  const updateDispute = async (disputeId, status, resolutionText) => {
    setActionLoading(disputeId)
    try {
      const res = await fetch('/api/disputes', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ disputeId, status, resolution: resolutionText }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error || 'Action failed')
      toast.success('Dispute updated')
      setNote({ id: '', text: '' })
      fetchDisputes()
    } catch (err) {
      toast.error(err.message || 'Action failed')
    } finally {
      setActionLoading(null)
    }
  }

  if (loading) return <Loading />

  if (error) return (
    <div className="min-h-[60vh] flex flex-col items-center justify-center text-center gap-3 px-4">
      <h1 className="text-xl sm:text-2xl font-medium text-slate-700">Unable to load disputes</h1>
      <p className="text-sm text-slate-500">{error}</p>
      <button onClick={fetchDisputes} className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-700">
        Try again
      </button>
    </div>
  )

  return (
    <div className="min-h-[70vh] px-4 sm:px-6">
      <div className="my-12 max-w-5xl mx-auto">
        <PageTitle
          heading="My Disputes"
          text={`${disputes.length} dispute${disputes.length === 1 ? '' : 's'} on your account`}
          linkText={'Go to orders'}
          href="/orders"
        />

        {disputes.length === 0 ? (
          <div className="min-h-[40vh] flex flex-col items-center justify-center text-slate-400 gap-2">
            <MessageSquareXIcon size={40} />
            <h1 className="text-xl sm:text-2xl font-medium text-slate-600">No disputes yet</h1>
            <p className="text-sm text-slate-400">Disputes related to your orders will appear here.</p>
          </div>
        ) : (
          <div className="space-y-4 mt-8">
            {disputes.map((d) => (
              <div key={d.id} className="bg-white rounded-lg border border-gray-200 shadow-sm p-5">
                <div className="flex justify-between items-start mb-3">
                  <div>
                    <span className={`px-2.5 py-1 rounded-full text-xs font-semibold uppercase ${STATUS_COLORS[d.status]}`}>
                      {d.status.replaceAll("_", " ")}
                    </span>
                    <h3 className="font-semibold text-slate-800 mt-2">
                      Order #{d.order?.id?.slice(-8)} — {d.order?.store?.name || 'Unknown store'}
                    </h3>
                    <p className="text-xs text-gray-500">Total: Ksh {d.order?.total} | Opened: {d.createdAt ? format(new Date(d.createdAt), "dd MMM yyyy") : ""}</p>
                  </div>
                </div>

                <div className="bg-red-50 border border-red-100 rounded p-3 text-sm mb-3">
                  <strong>Reason:</strong> {d.reason}
                </div>

                {d.resolution && (
                  <div className="bg-green-50 border border-green-100 rounded p-3 text-sm mb-3">
                    <strong>Resolution:</strong> {d.resolution}
                  </div>
                )}

                {d.status !== "RESOLVED_BUYER" && d.status !== "RESOLVED_VENDOR" && d.status !== "CANCELLED" && (
                  <div className="border-t pt-3 mt-3 flex flex-wrap gap-2 items-center">
                    <input
                      type="text"
                      placeholder="Add a note..."
                      value={note.id === d.id ? note.text : ""}
                      onChange={(e) => setNote({ id: d.id, text: e.target.value })}
                      className="text-sm border border-slate-200 rounded px-3 py-1.5 flex-1 min-w-[200px]"
                    />
                    <button
                      onClick={() => updateDispute(d.id, "VENDOR_RESPONSE", note.text)}
                      disabled={actionLoading === d.id}
                      className="px-3 py-1.5 bg-blue-600 text-white rounded text-xs font-medium disabled:opacity-50"
                    >
                      Add response
                    </button>
                    <button
                      onClick={() => updateDispute(d.id, "ARBITRATION", note.text)}
                      disabled={actionLoading === d.id}
                      className="px-3 py-1.5 bg-purple-600 text-white rounded text-xs font-medium disabled:opacity-50"
                    >
                      Request arbitration
                    </button>
                  </div>
                )}

                {d.status === "RESOLVED_BUYER" && (
                  <div className="mt-3 flex items-center gap-2 text-xs text-green-700">
                    <CheckCircle2Icon size={14} /> Resolved in buyer&apos;s favor
                  </div>
                )}
                {d.status === "RESOLVED_VENDOR" && (
                  <div className="mt-3 flex items-center gap-2 text-xs text-green-700">
                    <CheckCircle2Icon size={14} /> Resolved in vendor&apos;s favor
                  </div>
                )}
                {d.status === "CANCELLED" && (
                  <div className="mt-3 flex items-center gap-2 text-xs text-gray-600">
                    <BanIcon size={14} /> Dispute dismissed
                  </div>
                )}
                {(d.status === "OPEN" || d.status === "VENDOR_RESPONSE") && (
                  <div className="mt-3 flex items-center gap-2 text-xs text-amber-700">
                    <ClockIcon size={14} /> Awaiting resolution
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
