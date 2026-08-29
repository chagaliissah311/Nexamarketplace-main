'use client'

import Link from 'next/link'
import { useCallback, useEffect, useState } from 'react'
import { AlertCircle, ChevronLeft, ChevronRight, RefreshCw, Search, Store, UserRound } from 'lucide-react'
import Loading from '@/components/Loading'

export default function AdminUsersPage() {
  const [data, setData] = useState(null)
  const [query, setQuery] = useState('')
  const [role, setRole] = useState('')
  const [page, setPage] = useState(1)
  const [error, setError] = useState('')
  const [refreshKey, setRefreshKey] = useState(0)

  const loadUsers = useCallback(async (signal) => {
    setError('')
    const params = new URLSearchParams({ page: String(page), limit: '25' })
    if (query) params.set('q', query)
    if (role) params.set('role', role)
    try {
      const response = await fetch(`/api/admin/users?${params}`, { cache: 'no-store', credentials: 'same-origin', signal })
      const payload = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(payload.error || `Unable to load users (${response.status})`)
      setData(payload)
    } catch (loadError) {
      if (loadError.name !== 'AbortError') setError(loadError.message || 'Unable to load users')
    }
  }, [page, query, role])

  useEffect(() => {
    const controller = new AbortController()
    const timer = setTimeout(() => loadUsers(controller.signal), 250)
    return () => { clearTimeout(timer); controller.abort() }
  }, [loadUsers, refreshKey])

  if (!data && !error) return <Loading />

  return <div className="space-y-5">
    <div><p className="text-xs font-semibold uppercase tracking-[.18em] text-[#6C63FF]">Identity operations</p><h2 className="mt-1 text-2xl font-bold">Users</h2><p className="mt-1 text-slate-500">Search customers and inspect their complete platform history.</p></div>
    <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:flex-row">
      <label className="flex flex-1 items-center gap-2 rounded-xl border border-slate-200 px-3"><Search size={17} className="text-slate-400" /><input value={query} onChange={(event) => { setQuery(event.target.value); setPage(1) }} placeholder="Search name or email" className="h-11 w-full outline-none" /></label>
      <select value={role} onChange={(event) => { setRole(event.target.value); setPage(1) }} className="h-11 rounded-xl border border-slate-200 bg-white px-3"><option value="">All roles</option><option>BUYER</option><option>VENDOR</option><option>ADMIN</option></select>
    </div>
    {error && <div className="flex items-center justify-between gap-4 rounded-2xl border border-red-200 bg-red-50 p-4 text-red-800"><div className="flex items-center gap-3"><AlertCircle size={20} /><div><p className="font-semibold">Users could not be loaded</p><p className="text-xs">{error}</p></div></div><button onClick={() => setRefreshKey((value) => value + 1)} className="inline-flex items-center gap-2 rounded-lg border border-red-300 bg-white px-3 py-2 text-xs font-semibold"><RefreshCw size={14} />Retry</button></div>}
    {data && <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
      <div className="overflow-x-auto"><table className="w-full min-w-[760px] text-left"><thead><tr className="bg-slate-50 text-[11px] uppercase tracking-wider text-slate-500"><th className="px-5 py-3">User</th><th className="px-5 py-3">Role</th><th className="px-5 py-3">Store</th><th className="px-5 py-3">Orders</th><th className="px-5 py-3">Votes</th><th className="px-5 py-3">Contributions</th><th /></tr></thead>
        <tbody className="divide-y divide-slate-100">{data.users?.map((user) => <tr key={user.id} className="hover:bg-slate-50"><td className="px-5 py-4"><div className="flex items-center gap-3"><span className="grid h-9 w-9 place-items-center rounded-full bg-violet-50 font-bold text-[#6C63FF]"><UserRound size={17} /></span><div><p className="font-semibold">{user.name}</p><p className="text-xs text-slate-400">{user.email}</p></div></div></td><td className="px-5 py-4"><span className="rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-bold">{user.role}</span></td><td className="px-5 py-4">{user.store ? <span className="inline-flex items-center gap-1 text-xs"><Store size={14} />{user.store.name}</span> : '—'}</td><td className="px-5 py-4">{user._count?.buyerOrders ?? 0}</td><td className="px-5 py-4">{user._count?.votes ?? 0}</td><td className="px-5 py-4">{user._count?.contributions ?? 0}</td><td className="px-5 py-4 text-right"><Link href={`/admin/users/${user.id}`} className="text-xs font-semibold text-[#6C63FF]">Open 360°</Link></td></tr>)}
          {!data.users?.length && <tr><td colSpan={7} className="px-5 py-12 text-center text-sm text-slate-500">No users match the current filters.</td></tr>}</tbody></table></div>
      <div className="flex items-center justify-between border-t border-slate-100 p-4"><p className="text-xs text-slate-500">{data.total} users · Page {data.page} of {data.pages}</p><div className="flex gap-2"><button disabled={page <= 1} onClick={() => setPage((value) => value - 1)} className="rounded-lg border p-2 disabled:opacity-30"><ChevronLeft size={16} /></button><button disabled={page >= data.pages} onClick={() => setPage((value) => value + 1)} className="rounded-lg border p-2 disabled:opacity-30"><ChevronRight size={16} /></button></div></div>
    </div>}
  </div>
}
