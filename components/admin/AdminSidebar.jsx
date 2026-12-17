'use client'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useClerk, useUser } from '@clerk/nextjs'
import { AlertTriangle, BarChart3, BookOpen, Boxes, Building2, CalendarDays, ClipboardCheck, Download, FileText, LayoutDashboard, LogOut, Mail, PlusCircle, RotateCcw, Settings, ShieldCheck, ShoppingCart, Star, Store, TicketPercent, Users, Wallet, X } from 'lucide-react'

const sections = [
  { label: 'Overview', links: [
    ['Dashboard', '/admin', LayoutDashboard], ['Analytics', '/admin/analytics', BarChart3],
    ['Users', '/admin/users', Users], ['Orders', '/admin/orders', ShoppingCart],
    ['Products', '/admin/manage-product', Boxes], ['Settings', '/admin/guides', Settings],
  ] },
  { label: 'Marketplace', links: [
    ['Store Applications', '/admin/stores', Store], ['Verifications', '/admin/verifications', ShieldCheck],
    ['Rental Applications', '/admin/manage-rentals', Building2], ['Add Product', '/admin/add-product', PlusCircle],
    ['Coupons', '/admin/coupons', TicketPercent], ['Reviews', '/admin/reviews', Star],
    ['Disputes', '/admin/disputes', AlertTriangle], ['Payouts', '/admin/payouts', Wallet],
    ['Event Refunds', '/admin/event-refunds', RotateCcw],
    ['Service Payment Reviews', '/admin/service-booking-payments', ClipboardCheck], ['Stay Refunds', '/admin/stay-refunds', RotateCcw],
    ['Finance Center', '/admin/finance', Wallet], ['Trust & Safety', '/admin/trust', ShieldCheck],
    ['Fundraising Console', '/fundraising-admin', ClipboardCheck],
  ] },
  { label: 'Programs', links: [
    ['Contributors', '/admin/contributors', Users], ['Creators', '/admin/creators', ShieldCheck], ['Audition Applications', '/admin/auditions', CalendarDays], ['Contestant Referrals', '/admin/contestants', Users],
    ['Education', '/admin/education', BookOpen], ['About & leadership', '/admin/about', Users], ['Event Staff', '/admin/event-staff', CalendarDays],
    ['Brand Ambassadors', '/admin/ambassadors', Users],
    ['Newsletter', '/admin/newsletter', Mail],
  ] },
  { label: 'Voting', links: [
    ['Manage Polls', '/admin/polls', CalendarDays], ['Manage Votes', '/admin/votes', BarChart3],
    ['Vote Revenue', '/admin/vote-revenue', Download], ['Vote Audit Log', '/admin/vote-audit', FileText],
  ] },
  { label: 'System', links: [
    ['Operational Health', '/admin/operations', BarChart3], ['Audit Log', '/admin/audit', FileText],
  ] },
]

export default function AdminSidebar({ collapsed, mobileOpen, onClose }) {
  const pathname = usePathname(); const { signOut } = useClerk(); const { user } = useUser()
  const name = user?.fullName || user?.firstName || 'Admin User'
  const initials = name.split(' ').map(part => part[0]).join('').slice(0, 2).toUpperCase()
  return <>
    {mobileOpen && <button aria-label="Close navigation" onClick={onClose} className="fixed inset-0 z-40 bg-slate-950/45 md:hidden" />}
    <aside className={`fixed inset-y-0 left-0 z-50 flex w-64 flex-col bg-[#1a1a2e] text-white shadow-xl transition-all duration-300 md:w-20 md:translate-x-0 ${collapsed ? 'lg:w-20' : 'lg:w-64'} ${mobileOpen ? 'translate-x-0' : '-translate-x-full'}`}>
      <div className="flex h-20 items-center gap-3 border-b border-white/10 px-5 md:justify-center md:px-3 lg:justify-start lg:px-5"><span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[#6C63FF] text-lg font-black">N</span><div className={`min-w-0 md:hidden ${collapsed ? 'lg:hidden' : 'lg:block'}`}><p className="truncate text-base font-bold">NexaAfriqa</p><p className="text-[11px] font-semibold uppercase tracking-[.18em] text-violet-300">Admin console</p></div><button onClick={onClose} aria-label="Close navigation" className="ml-auto rounded-lg p-2 text-slate-300 hover:bg-white/10 md:hidden"><X size={18}/></button></div>
      <nav className="flex-1 space-y-5 overflow-y-auto px-3 py-5">{sections.map(section => <div key={section.label}><p className={`mb-2 px-3 text-[10px] font-bold uppercase tracking-[.18em] text-slate-500 md:hidden ${collapsed ? 'lg:hidden' : 'lg:block'}`}>{section.label}</p><div className="space-y-1">{section.links.map(([name, href, Icon]) => { const active = href === '/admin' ? pathname === href : pathname.startsWith(href); return <Link key={`${section.label}-${name}`} href={href} onClick={onClose} title={name} className={`flex min-h-10 items-center gap-3 rounded-xl px-3 py-2 font-medium transition md:justify-center lg:justify-start ${collapsed ? 'lg:justify-center' : ''} ${active ? 'bg-[#6C63FF] text-white shadow-lg shadow-violet-950/30' : 'text-slate-300 hover:bg-white/10 hover:text-white'}`}><Icon size={18}/><span className={`md:hidden ${collapsed ? 'lg:hidden' : 'lg:block'}`}>{name}</span></Link> })}</div></div>)}</nav>
      <div className="border-t border-white/10 p-3"><div className={`flex items-center gap-3 rounded-xl bg-white/5 p-3 md:justify-center lg:justify-start ${collapsed ? 'lg:justify-center' : ''}`}><span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-violet-200 text-xs font-bold text-violet-950">{initials}</span><div className={`min-w-0 flex-1 md:hidden ${collapsed ? 'lg:hidden' : 'lg:block'}`}><p className="truncate text-xs font-semibold">{name}</p><p className="text-[11px] text-slate-400">Administrator</p></div><button onClick={() => signOut({ redirectUrl: '/' })} aria-label="Log out" className={`rounded-lg p-2 text-slate-400 hover:bg-white/10 hover:text-white md:hidden ${collapsed ? 'lg:hidden' : 'lg:block'}`}><LogOut size={17}/></button></div></div>
    </aside>
  </>
}
