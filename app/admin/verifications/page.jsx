'use client'

import { useCallback, useEffect, useState } from 'react'
import toast from 'react-hot-toast'
import AsyncState from '@/components/ui/AsyncState'

export default function AdminVerifications() {
  const [items, setItems] = useState([])
  const [status, setStatus] = useState('PENDING')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    const response = await fetch(`/api/admin/verifications?status=${status}`, { cache: 'no-store' })
    const data = await response.json().catch(() => ({}))
    setLoading(false)
    if (!response.ok) {
      const message = data.error || 'Unable to load verifications'
      setError(message)
      return toast.error(message)
    }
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
    <div className="flex flex-wrap items-center justify-between gap-3"><div><h1 className="text-2xl font-semibold text-slate-900">Publisher verification</h1><p className="text-sm text-slate-500">Review private identity evidence. Approval is not a performance guarantee.</p></div><select aria-label="Filter verification status" value={status} onChange={(event) => setStatus(event.target.value)} className="ui-input mt-0 w-auto">{['PENDING', 'APPROVED', 'REJECTED'].map(value => <option key={value}>{value}</option>)}</select></div>
    {loading ? <div className="mt-8"><AsyncState type="loading" title="Loading applications" /></div> : error ? <div className="mt-8"><AsyncState type="error" title="Could not load applications" message={error} action={<button className="ui-button ui-button-secondary" onClick={load}>Try again</button>} /></div> : <div className="mt-6 grid gap-4">{items.map(item => {
      const metadata = item.metadata || {}
      return <article key={item.id} className="ui-card p-5">
        {metadata.storeIdentityPhotos && <div className="mb-4 flex flex-wrap gap-2">{[["face", "Face photo"], ["front", "ID front"], ["back", "ID back"]].map(([kind, label]) => <a key={kind} href={`/api/admin/verifications/${item.id}/document?kind=${kind}`} target="_blank" rel="noreferrer" className="ui-button ui-button-secondary">{label}</a>)}</div>}
        <div className="flex flex-wrap justify-between gap-3"><div><h2 className="font-semibold text-slate-900">{item.user.name}</h2><p className="text-sm">{item.user.email} · {item.profileType}</p><p className="text-sm">Store: {item.user.store?.name || 'None'}</p></div><span className="h-fit rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold">{item.identityStatus}</span></div>
        <dl className="mt-4 grid gap-2 text-sm sm:grid-cols-2"><div><dt className="font-medium">Legal name</dt><dd>{metadata.legalName || 'Not supplied'}</dd></div><div><dt className="font-medium">Phone</dt><dd>{metadata.phone || 'Not supplied'}</dd></div></dl>
        {metadata.documentFilePath ? <a href={`/api/admin/verifications/${item.id}/document`} target="_blank" rel="noreferrer" className="ui-button ui-button-secondary mt-4 text-blue-700">Open private document</a> : metadata.documentUrl ? <p className="ui-status ui-status-warning mt-4">Legacy document: ask the applicant to resubmit using private storage.</p> : null}
        {item.auditLogs?.length > 0 && <p className="mt-3 text-xs text-slate-500">Last review: {item.auditLogs[0].fromStatus} → {item.auditLogs[0].toStatus}{item.auditLogs[0].reason ? ` — ${item.auditLogs[0].reason}` : ''}</p>}
        <div className="mt-4 flex flex-wrap gap-2"><button onClick={() => review(item, 'APPROVED')} className="ui-button bg-green-600 text-white hover:bg-green-700">Approve identity</button><button onClick={() => review(item, 'REJECTED')} className="ui-button ui-button-danger">Reject</button></div>
      </article>
    })}{!items.length && <AsyncState type="empty" title={`No ${status.toLowerCase()} applications`} message="Applications will appear here when their status matches this filter." />}</div>}
  </main>
}
