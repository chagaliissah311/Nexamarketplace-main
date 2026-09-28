'use client'
import { useEffect, useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { Activity, AlertTriangle, ArrowDownRight, ArrowUpRight, BookOpen, Building2, CalendarDays, CircleDollarSign, List, Mail, Receipt, ShieldCheck, ShoppingBag, Star, Store, TrendingUp, Users, Vote, Wallet } from 'lucide-react'
import Loading from '@/components/Loading'
import AdminDashboardCharts from '@/components/admin/AdminDashboardCharts'

const currency = value => `KSh ${Number(value || 0).toLocaleString(undefined, { maximumFractionDigits: 0 })}`
const badge = { COMPLETED: 'bg-emerald-50 text-emerald-700', CONFIRMED: 'bg-blue-50 text-blue-700', CANCELLED: 'bg-red-50 text-red-700', REFUNDED: 'bg-amber-50 text-amber-700', ORDER_PLACED: 'bg-violet-50 text-violet-700' }

const transactionKpis = [
  ['Marketplace Revenue', currency(data?.transactionSummary?.orderRevenue?.value), CircleDollarSign],
  ['Service Booking Revenue', currency(data?.transactionSummary?.serviceBookingRevenue?.value), Receipt],
  ['Vote Revenue', currency(Number(data?.transactionSummary?.voteRevenue?.value || 0) / 100), Vote],
  ['Total Transactions', Number(data?.transactionSummary?.totalOrders || 0) + Number(data?.transactionSummary?.totalBookings || 0) + Number(data?.transactionSummary?.totalVotes || 0), List],
]

export default function AdminDashboard() {
  const router = useRouter(); const [loading, setLoading] = useState(true); const [data, setData] = useState(null)
  useEffect(() => { const controller = new AbortController(); fetch('/api/admin', { cache: 'no-store', signal: controller.signal }).then(async response => { const payload = await response.json().catch(() => ({})); if (!response.ok) throw new Error(payload.error || 'Unable to load dashboard'); setData(payload) }).catch(error => { if (error.name !== 'AbortError') router.replace('/') }).finally(() => setLoading(false)); return () => controller.abort() }, [router])
  const kpis = useMemo(() => [
    ['Total Revenue', currency(data?.kpis?.totalRevenue?.value), data?.kpis?.totalRevenue?.change || 0, CircleDollarSign],
    ['Active Users', Number(data?.kpis?.activeUsers?.value || 0).toLocaleString(), data?.kpis?.activeUsers?.change || 0, Users],
    ['New Orders', Number(data?.kpis?.newOrders?.value || 0).toLocaleString(), data?.kpis?.newOrders?.change || 0, ShoppingBag],
    ['Conversion Rate', `${Number(data?.kpis?.conversionRate?.value || 0).toFixed(1)}%`, data?.kpis?.conversionRate?.change || 0, TrendingUp],
  ], [data])
  const tkpis = useMemo(() => transactionKpis.map(([title, value, change, Icon]) => [title, value, change, Icon]), [data])
  if (loading) return <Loading/>; if (!data) return null
  const orders = data.allOrders || []
  const summary = data.transactionSummary || {}
  const management = [
    ['Store applications', 'Review and approve new storefronts', '/admin/stores', Store],
    ['Rental applications', 'Manage rental listings and availability', '/admin/manage-rentals', Building2],
    ['Contributors', 'Review applications and contributions', '/admin/contributors', Users],
    ['Verifications', 'Moderate identity verification requests', '/admin/verifications', ShieldCheck],
    ['Creators', 'Manage creator applications', '/admin/creators', Star],
    ['Payouts', 'Review withdrawal and payout requests', '/admin/payouts', Wallet],
    ['Disputes', 'Resolve marketplace disputes', '/admin/disputes', AlertTriangle],
    ['Education', 'Manage institutions and catalogue', '/admin/education', BookOpen],
    ['Events & staff', 'Assign event access and staff', '/admin/event-staff', CalendarDays],
    ['Homepage banners', 'Edit the main hero banners and promo text', '/admin/homepage', Mail],
    ['About & leadership', 'Publish founders, contributors, sponsors, and ambassadors', '/admin/about', Users],
    ['Newsletter', 'Manage newsletter subscribers', '/admin/newsletter', Mail],
  ]
  return <div className="space-y-6">
    <div><p className="text-xs font-semibold uppercase tracking-[.18em] text-[#6C63FF]">Overview</p><h2 className="mt-1 text-2xl font-bold tracking-tight sm:text-3xl">Welcome back</h2><p className="mt-1 text-slate-500">Here is what is happening across NexaAfriqa today.</p></div>
    <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">{kpis.map(([title, value, change, Icon]) => { const positive = change >= 0; return <article key={title} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"><div className="flex items-start justify-between"><div><p className="text-xs font-medium text-slate-500">{title}</p><p className="mt-2 text-2xl font-bold tracking-tight text-slate-950">{value}</p></div><span className="grid h-11 w-11 place-items-center rounded-xl bg-violet-50 text-[#6C63FF]"><Icon size={21}/></span></div><div className={`mt-4 flex items-center gap-1 text-xs font-semibold ${positive ? 'text-emerald-600' : 'text-red-600'}`}>{positive ? <ArrowUpRight size={14}/> : <ArrowDownRight size={14}/>} {Math.abs(change).toFixed(1)}% <span className="font-normal text-slate-400">vs last period</span></div></article>})}</section>
    <AdminDashboardCharts revenueSeries={data.revenueSeries} ordersByCategory={data.ordersByCategory}/>
    <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      {tkpis.map(([title, value, change, Icon]) => { const positive = change >= 0; return <article key={title} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"><div className="flex items-start justify-between"><div><p className="text-xs font-medium text-slate-500">{title}</p><p className="mt-2 text-2xl font-bold tracking-tight text-slate-950">{value}</p></div><span className="grid h-11 w-11 place-items-center rounded-xl bg-violet-50 text-[#6C63FF]"><Icon size={21}/></span></div><div className={`mt-4 flex items-center gap-1 text-xs font-semibold ${positive ? 'text-emerald-600' : 'text-red-600'}`}>{positive ? <ArrowUpRight size={14}/> : <ArrowDownRight size={14}/>} {Math.abs(change).toFixed(1)}% <span className="font-normal text-slate-400">vs last period</span></div></article>})}</section>
    <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"><div className="mb-5 flex items-center justify-between"><div><h2 className="font-bold">Transaction breakdown</h2><p className="mt-1 text-xs text-slate-500">All payment types across the platform</p></div><a href="/admin/orders" className="text-xs font-semibold text-[#6C63FF] hover:underline">View all</a></div><div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      <div className="rounded-xl border border-slate-200 bg-slate-50 p-4"><p className="text-xs font-medium text-slate-500">Marketplace Orders</p><p className="mt-1 text-xl font-bold text-slate-900">{summary.totalOrders || 0}</p></div>
      <div className="rounded-xl border border-slate-200 bg-slate-50 p-4"><p className="text-xs font-medium text-slate-500">Service Booking Payments</p><p className="mt-1 text-xl font-bold text-slate-900">{summary.totalBookings || 0}</p></div>
      <div className="rounded-xl border border-slate-200 bg-slate-50 p-4"><p className="text-xs font-medium text-slate-500">Vote Payments</p><p className="mt-1 text-xl font-bold text-slate-900">{summary.totalVotes || 0}</p></div>
      <div className="rounded-xl border border-slate-200 bg-slate-50 p-4"><p className="text-xs font-medium text-slate-500">Contribution Orders</p><p className="mt-1 text-xl font-bold text-slate-900">{summary.totalContributions || 0}</p></div>
      <div className="rounded-xl border border-slate-200 bg-slate-50 p-4"><p className="text-xs font-medium text-slate-500">Payouts</p><p className="mt-1 text-xl font-bold text-slate-900">{summary.totalPayouts || 0}</p></div>
      <div className="rounded-xl border border-slate-200 bg-slate-50 p-4"><p className="text-xs font-medium text-slate-500">Withdrawals</p><p className="mt-1 text-xl font-bold text-slate-900">{summary.totalWithdrawals || 0}</p></div>
      <div className="rounded-xl border border-slate-200 bg-slate-50 p-4"><p className="text-xs font-medium text-slate-500">Refunds</p><p className="mt-1 text-xl font-bold text-slate-900">{summary.totalRefunds || 0}</p></div>
      <div className="rounded-xl border border-amber-200 bg-amber-50 p-4"><p className="text-xs font-medium text-amber-700">Pending Review</p><p className="mt-1 text-xl font-bold text-amber-900">{(summary.pendingPayouts || 0) + (summary.pendingWithdrawals || 0) + (summary.pendingRefunds || 0)}</p></div>
    </div></section>
    <section className="grid gap-5 xl:grid-cols-[minmax(0,1.65fr)_minmax(300px,.75fr)]">
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm"><div className="flex items-center justify-between border-b border-slate-100 p-5"><div><h2 className="font-bold">Recent orders</h2><p className="mt-1 text-xs text-slate-500">Latest marketplace transactions</p></div><button onClick={() => router.push('/admin/orders')} className="text-xs font-semibold text-[#6C63FF] hover:underline">View all</button></div><div className="overflow-x-auto"><table className="w-full min-w-[650px] text-left"><thead><tr className="bg-slate-50 text-[11px] uppercase tracking-wider text-slate-500"><th className="px-5 py-3">ID</th><th className="px-5 py-3">Customer</th><th className="px-5 py-3">Amount</th><th className="px-5 py-3">Status</th><th className="px-5 py-3">Date</th></tr></thead><tbody className="divide-y divide-slate-100">{orders.map(order => <tr key={order.id} className="hover:bg-slate-50/70"><td className="px-5 py-4 font-mono text-xs font-semibold text-slate-600">#{order.id.slice(-7).toUpperCase()}</td><td className="px-5 py-4"><p className="font-semibold text-slate-800">{order.user?.name || 'Guest customer'}</p><p className="text-xs text-slate-400">{order.user?.email || 'No email'}</p></td><td className="px-5 py-4 font-semibold">{currency(order.total)}</td><td className="px-5 py-4"><span className={`rounded-full px-2.5 py-1 text-[11px] font-bold ${badge[order.status] || 'bg-slate-100 text-slate-600'}`}>{order.status.replaceAll('_',' ')}</span></td><td className="px-5 py-4 text-xs text-slate-500">{new Date(order.createdAt).toLocaleDateString()}</td></tr>)}</tbody></table></div></div>
      <aside className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"><div className="mb-5 flex items-center gap-2"><span className="grid h-9 w-9 place-items-center rounded-lg bg-violet-50 text-[#6C63FF]"><Activity size={18}/></span><div><h2 className="font-bold">Activity</h2><p className="text-xs text-slate-500">Latest updates</p></div></div><div>{orders.slice(0,6).map((order,index) => <div key={order.id} className="relative flex gap-3 pb-5"><div className="relative z-10 mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full bg-[#6C63FF] ring-4 ring-violet-50"/>{index < Math.min(orders.length,6)-1 && <span className="absolute left-[4px] top-4 h-full w-px bg-slate-200"/>}<div><p className="text-xs leading-5 text-slate-600"><span className="font-semibold text-slate-900">{order.user?.name || 'A customer'}</span> placed order <span className="font-mono">#{order.id.slice(-6)}</span></p><time className="mt-1 block text-[11px] text-slate-400">{new Date(order.createdAt).toLocaleString()}</time></div></div>)}</div></aside>
    </section>
    <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"><div className="mb-5"><h2 className="font-bold">Management center</h2><p className="mt-1 text-xs text-slate-500">All administrative workflows in one place</p></div><div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">{management.map(([title,description,href,Icon]) => <Link key={title} href={href} className="group rounded-xl border border-slate-200 p-4 transition hover:-translate-y-0.5 hover:border-violet-300 hover:shadow-md"><span className="grid h-9 w-9 place-items-center rounded-lg bg-violet-50 text-[#6C63FF]"><Icon size={18}/></span><h3 className="mt-3 text-sm font-bold group-hover:text-[#6C63FF]">{title}</h3><p className="mt-1 text-xs leading-5 text-slate-500">{description}</p></Link>)}</div></section>
  </div>
}
