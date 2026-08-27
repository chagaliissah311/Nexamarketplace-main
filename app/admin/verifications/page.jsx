'use client'

import { useCallback, useEffect, useState } from 'react'
import toast from 'react-hot-toast'

export default function AdminVerifications() {
  const [items, setItems] = useState([])
  const [status, setStatus] = useState('PENDING')
  const [loading, setLoading] = useState(true)

  const load = useCallback(async () => {
    setLoading(true)
    const response = await fetch(`/api/admin/verifications?status=${status}`, { cache: 'no-store' })
    const data = await response.json().catch(() => ({}))
    setLoading(false)
    if (!response.ok) return toast.error(data.error || 'Unable to load verifications')
    setItems(data.verifications || [])
  }, [status])

  useEffect(() => { load() }, [load])

  async function review(item, nextStatus) {
    const reason = nextStatus === 'REJECTED' ? window.prompt('Give the applicant a clear rejection reason:') : ''
    if (nextStatus === 'REJECTED' && !reason) return
    const response = await fetch('/api/admin/verifications', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: item.id, status: nextStatus, reason, phoneVerified: true, payoutVerified: true }) })
    const data = await response.json().catch(() => ({}))
    if (!response.ok) return toast.error(data.error || 'Review failed')
    toast.success(`Verification ${nextStatus.toLowerCase()}`)
    load()
  }

  return <main className="mb-28 max-w-6xl text-slate-700">
    <div className="flex flex-wrap items-center justify-between gap-3"><div><h1 className="text-2xl font-semibold text-slate-900">Vendor verification</h1><p className="text-sm text-slate-500">Review identity evidence. Approval is not a performance guarantee.</p></div><select value={status} onChange={(event) => setStatus(event.target.value)} className="rounded-lg border px-3 py-2">{['PENDING', 'APPROVED', 'REJECTED'].map(value => <option key={value}>{value}</option>)}</select></div>
    {loading ? <p className="mt-8">Loading…</p> : <div className="mt-6 grid gap-4">{items.map(item => {
      const metadata = item.metadata || {}
      return <article key={item.id} className="rounded-xl border bg-white p-5 shadow-sm">
        <div className="flex flex-wrap justify-between gap-3"><div><h2 className="font-semibold text-slate-900">{item.user.name}</h2><p className="text-sm">{item.user.email} · {item.profileType}</p><p className="text-sm">Store: {item.user.store?.name || 'None'}</p></div><span className="h-fit rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold">{item.identityStatus}</span></div>
        <dl className="mt-4 grid gap-2 text-sm sm:grid-cols-2"><div><dt className="font-medium">Legal name</dt><dd>{metadata.legalName || 'Not supplied'}</dd></div><div><dt className="font-medium">Phone</dt><dd>{metadata.phone || 'Not supplied'}</dd></div></dl>
        {metadata.documentUrl && <a href={metadata.documentUrl} target="_blank" rel="noreferrer" className="mt-4 inline-block rounded border px-3 py-2 text-sm font-medium text-blue-700">Open submitted document</a>}
        {item.auditLogs?.length > 0 && <p className="mt-3 text-xs text-slate-500">Last review: {item.auditLogs[0].fromStatus} → {item.auditLogs[0].toStatus}{item.auditLogs[0].reason ? ` — ${item.auditLogs[0].reason}` : ''}</p>}
        <div className="mt-4 flex gap-2"><button onClick={() => review(item, 'APPROVED')} className="rounded bg-green-600 px-4 py-2 text-sm font-semibold text-white">Approve identity</button><button onClick={() => review(item, 'REJECTED')} className="rounded bg-red-600 px-4 py-2 text-sm font-semibold text-white">Reject</button></div>
      </article>
    })}{!items.length && <p className="rounded-xl border bg-white p-8 text-center text-slate-500">No {status.toLowerCase()} applications.</p>}</div>}
  </main>
}
