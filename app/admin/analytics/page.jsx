'use client'
import Link from 'next/link'
import { useEffect, useState } from 'react'
import { BarChart3, BookOpen, CalendarDays, CheckCircle2, CircleDollarSign, ShoppingBag, Store, Users, Vote } from 'lucide-react'
import Loading from '@/components/Loading'
import PlatformAnalyticsChart from '@/components/admin/PlatformAnalyticsChart'

const money = value => `KSh ${Number(value || 0).toLocaleString(undefined, { maximumFractionDigits: 0 })}`
const pct = value => `${Number(value || 0).toFixed(1)}%`

export default function AnalyticsPage() {
  const [data, setData] = useState(null); const [error, setError] = useState('')
  useEffect(() => { fetch('/api/admin/analytics', { cache: 'no-store' }).then(async response => { const payload = await response.json(); if (!response.ok) throw new Error(payload.error); setData(payload) }).catch(err => setError(err.message || 'Unable to load analytics')) }, [])
  if (!data && !error) return <Loading/>
  if (error) return <div className="rounded-2xl border border-red-200 bg-red-50 p-6 text-red-700">{error}</div>
  const headline = [
    ['Marketplace revenue', money(data.marketplaceRevenue), CircleDollarSign], ['Users', data.users.toLocaleString(), Users],
    ['Paid orders', data.paidOrders.toLocaleString(), ShoppingBag], ['Stores', data.stores.toLocaleString(), Store],
  ]
  const features = [
    { title: 'Marketplace commerce', icon: ShoppingBag, accent: 'bg-violet-50 text-violet-700', stats: [['Products', data.products], ['All orders', data.orders], ['Conversion', pct(data.conversionRate)], ['Refunds', data.refunds]] },
    { title: 'Education & contributors', icon: BookOpen, accent: 'bg-blue-50 text-blue-700', stats: [['Contributions', data.contributions], ['Approved', data.approvedContributions], ['Approval rate', pct(data.contributionApprovalRate)], ['Downloads', data.downloads]] },
    { title: 'Voting', icon: Vote, accent: 'bg-fuchsia-50 text-fuchsia-700', stats: [['Transactions', data.votes], ['Completed', data.completedVotes], ['Votes cast', data.voteCount], ['Revenue', money(Number(data.voteRevenue) / 100)]] },
    { title: 'Events & ticketing', icon: CalendarDays, accent: 'bg-amber-50 text-amber-700', stats: [['Events', data.events], ['Tickets', data.tickets], ['Check-ins', data.checkIns], ['Check-in rate', pct(data.checkInRate)]] },
    { title: 'Services & rentals', icon: CheckCircle2, accent: 'bg-emerald-50 text-emerald-700', stats: [['Service bookings', data.serviceBookings], ['Booking revenue', money(data.serviceBookingRevenue)], ['Paid, last 30 days', money(data.serviceBookingPayments)], ['Subscriptions', data.subscriptions]] },
    { title: 'Revenue channels', icon: BarChart3, accent: 'bg-rose-50 text-rose-700', stats: [['Marketplace', money(data.marketplaceRevenue)], ['Tickets', money(data.ticketRevenue)], ['Voting', money(Number(data.voteRevenue) / 100)], ['Service bookings', money(data.serviceBookingRevenue)], ['Total channels', money(Number(data.marketplaceRevenue) + Number(data.ticketRevenue) + Number(data.voteRevenue) / 100 + Number(data.serviceBookingRevenue))]] },
  ]
  return <div className="space-y-6">
    <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between"><div><p className="text-xs font-semibold uppercase tracking-[.18em] text-[#6C63FF]">Whole platform</p><h2 className="mt-1 text-2xl font-bold sm:text-3xl">Feature analytics</h2><p className="mt-1 text-slate-500">Performance across commerce, content, voting, events, services, and subscriptions.</p></div><Link href="/admin/vote-revenue" className="text-xs font-semibold text-[#6C63FF] hover:underline">Open detailed voting analytics →</Link></div>
    <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">{headline.map(([label,value,Icon]) => <article key={label} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"><div className="flex items-center justify-between"><div><p className="text-xs text-slate-500">{label}</p><p className="mt-2 text-2xl font-bold">{value}</p></div><span className="grid h-11 w-11 place-items-center rounded-xl bg-violet-50 text-[#6C63FF]"><Icon size={21}/></span></div></article>)}</section>
    <PlatformAnalyticsChart data={data.trend}/>
    <section className="grid gap-5 md:grid-cols-2 2xl:grid-cols-3">{features.map(feature => <article key={feature.title} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"><div className="mb-5 flex items-center gap-3"><span className={`grid h-10 w-10 place-items-center rounded-xl ${feature.accent}`}><feature.icon size={19}/></span><h3 className="font-bold">{feature.title}</h3></div><div className="grid grid-cols-2 gap-3">{feature.stats.map(([label,value]) => <div key={label} className="rounded-xl bg-slate-50 p-3"><p className="text-[11px] text-slate-500">{label}</p><p className="mt-1 truncate font-bold text-slate-900">{typeof value === 'number' ? value.toLocaleString() : value}</p></div>)}</div></article>)}</section>
  </div>
}
