'use client'

import Link from 'next/link'
import { useEffect, useRef, useState } from 'react'
import { usePathname, useRouter } from 'next/navigation'
import { useClerk, useUser } from '@clerk/nextjs'
import { Bell, Boxes, ChevronDown, CircleDollarSign, LogOut, Menu, PanelLeftClose, Search, Store, UserRound, Users } from 'lucide-react'
import NotificationsBell from '@/components/NotificationsBell'

const titles = { admin: 'Dashboard', analytics: 'Analytics', users: 'Users', orders: 'Orders', contributors: 'Contributors', 'manage-product': 'Products', 'vote-revenue': 'Voting Analytics', guides: 'Settings' }
const resultConfig = {
  users: { icon: Users, label: item => item.name, meta: item => `${item.email} · ${item.role}`, href: item => `/admin/users/${item.id}` },
  stores: { icon: Store, label: item => item.name, meta: item => `${item.storeType} · ${item.status}`, href: () => '/admin/stores' },
  products: { icon: Boxes, label: item => item.name, meta: item => String(item.category).replaceAll('_', ' '), href: () => '/admin/manage-product' },
  orders: { icon: CircleDollarSign, label: item => `Order #${item.id.slice(-8)}`, meta: item => `${item.user?.name || 'Customer'} · ${item.status}`, href: () => '/admin/orders' },
}

export default function AdminNavbar({ collapsed, onCollapse, onMenu }) {
  const pathname = usePathname(); const router = useRouter(); const { user } = useUser(); const { signOut } = useClerk()
  const [profileOpen, setProfileOpen] = useState(false); const [alertsOpen, setAlertsOpen] = useState(false); const [searchOpen, setSearchOpen] = useState(false)
  const [query, setQuery] = useState(''); const [command, setCommand] = useState({ actions: [], total: 0, results: null }); const ref = useRef(null); const searchRef = useRef(null)
  const segment = pathname.split('/').filter(Boolean).at(-1) || 'admin'; const title = titles[segment] || segment.replaceAll('-', ' ').replace(/\b\w/g, letter => letter.toUpperCase()); const name = user?.fullName || user?.firstName || 'Admin'

  useEffect(() => { fetch('/api/admin/command-center', { cache: 'no-store' }).then(r => r.ok ? r.json() : null).then(data => data && setCommand(data)).catch(() => {}) }, [])
  useEffect(() => { const timer = setTimeout(() => { if (query.trim().length < 2) return setCommand(current => ({ ...current, results: null })); fetch(`/api/admin/command-center?q=${encodeURIComponent(query)}`, { cache: 'no-store' }).then(r => r.json()).then(setCommand).catch(() => {}) }, 250); return () => clearTimeout(timer) }, [query])
  useEffect(() => { const key = event => { if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') { event.preventDefault(); setSearchOpen(true); setTimeout(() => searchRef.current?.focus(), 0) } }; window.addEventListener('keydown', key); return () => window.removeEventListener('keydown', key) }, [])
  useEffect(() => { const close = event => { if (!ref.current?.contains(event.target)) { setProfileOpen(false); setAlertsOpen(false) } }; document.addEventListener('mousedown', close); return () => document.removeEventListener('mousedown', close) }, [])

  const groups = command.results ? Object.entries(command.results).filter(([, items]) => items.length) : []
  return <header ref={ref} className="sticky top-0 z-30 flex h-20 items-center gap-3 border-b border-slate-200/80 bg-white/95 px-4 backdrop-blur sm:px-6 lg:px-8">
    <button onClick={onMenu} aria-label="Open navigation" className="rounded-xl border border-slate-200 p-2.5 text-slate-600 md:hidden"><Menu size={19}/></button>
    <button onClick={onCollapse} aria-label="Toggle sidebar" className="hidden rounded-xl p-2.5 text-slate-500 hover:bg-slate-100 md:block"><PanelLeftClose size={19} className={collapsed ? 'rotate-180' : ''}/></button>
    <h1 className="min-w-fit text-lg font-bold sm:text-xl">{title}</h1>
    <div className="relative ml-auto hidden w-full max-w-md sm:block">
      <label className="flex h-11 items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 focus-within:border-[#6C63FF] focus-within:ring-2 focus-within:ring-violet-100"><Search size={17} className="text-slate-400"/><input ref={searchRef} value={query} onFocus={() => setSearchOpen(true)} onChange={event => setQuery(event.target.value)} aria-label="Global search" placeholder="Search users, stores, orders, products..." className="w-full bg-transparent outline-none placeholder:text-slate-400"/><kbd className="rounded border bg-white px-1.5 py-0.5 text-[10px] text-slate-400">Ctrl K</kbd></label>
      {searchOpen && query.length >= 2 && <div className="absolute inset-x-0 top-13 max-h-[70vh] overflow-y-auto rounded-2xl border border-slate-200 bg-white p-2 shadow-2xl">{groups.length ? groups.map(([type, items]) => { const config = resultConfig[type]; return <div key={type} className="mb-2"><p className="px-3 py-2 text-[10px] font-bold uppercase tracking-wider text-slate-400">{type}</p>{items.map(item => <button key={item.id} onClick={() => { setSearchOpen(false); setQuery(''); router.push(config.href(item)) }} className="flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left hover:bg-violet-50"><span className="grid h-8 w-8 place-items-center rounded-lg bg-slate-100 text-[#6C63FF]"><config.icon size={16}/></span><span className="min-w-0"><span className="block truncate text-xs font-semibold">{config.label(item)}</span><span className="block truncate text-[11px] text-slate-400">{config.meta(item)}</span></span></button>)}</div> }) : <p className="p-5 text-center text-xs text-slate-500">No matching records found</p>}</div>}
    </div>
    <div className="relative"><button onClick={() => setAlertsOpen(value => !value)} aria-label="Action-required notifications" className="relative rounded-xl border border-slate-200 p-2.5 text-slate-600 hover:bg-slate-50"><Bell size={19}/>{command.total > 0 && <span className="absolute -right-1 -top-1 grid h-5 min-w-5 place-items-center rounded-full bg-red-500 px-1 text-[10px] font-bold text-white">{command.total > 99 ? '99+' : command.total}</span>}</button>{alertsOpen && <div className="absolute right-0 mt-2 w-80 rounded-2xl border border-slate-200 bg-white p-3 shadow-2xl"><div className="border-b border-slate-100 px-2 pb-3"><p className="font-bold">Action required</p><p className="text-[11px] text-slate-500">{command.total} items need attention</p></div><div className="max-h-80 overflow-y-auto py-2">{command.actions.length ? command.actions.map(action => <Link key={action.label} href={action.href} onClick={() => setAlertsOpen(false)} className="flex items-center justify-between rounded-xl px-3 py-2.5 hover:bg-slate-50"><span className="text-xs font-medium">{action.label}</span><span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${action.severity === 'critical' ? 'bg-red-50 text-red-700' : 'bg-amber-50 text-amber-700'}`}>{action.count}</span></Link>) : <p className="p-5 text-center text-xs text-slate-500">You are all caught up.</p>}</div></div>}</div>
    <div className="relative rounded-xl border border-slate-200 p-2.5"><NotificationsBell/></div>
    <div className="relative"><button onClick={() => setProfileOpen(value => !value)} className="flex items-center gap-2 rounded-xl border border-slate-200 p-1.5 pr-2 hover:bg-slate-50"><span className="grid h-8 w-8 place-items-center rounded-lg bg-violet-100 font-bold text-[#6C63FF]">{name[0]}</span><span className="hidden max-w-28 truncate text-xs font-semibold lg:block">{name}</span><ChevronDown size={14} className="text-slate-400"/></button>{profileOpen && <div className="absolute right-0 mt-2 w-48 rounded-xl border border-slate-200 bg-white p-2 shadow-xl"><button className="flex w-full items-center gap-2 rounded-lg px-3 py-2 hover:bg-slate-50"><UserRound size={16}/>Profile</button><button onClick={() => signOut({ redirectUrl: '/' })} className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-red-600 hover:bg-red-50"><LogOut size={16}/>Log out</button></div>}</div>
  </header>
}
