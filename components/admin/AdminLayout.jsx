'use client'
import { useState } from 'react'
import AdminNavbar from './AdminNavbar'
import AdminSidebar from './AdminSidebar'
import { Toaster } from 'react-hot-toast'

export default function AdminLayout({ children }) {
  const [collapsed, setCollapsed] = useState(false)
  const [mobileOpen, setMobileOpen] = useState(false)
  return <>
    <Toaster position="top-center" />
    <div className="admin-shell min-h-screen bg-[#f7f7fb] text-sm text-slate-900 [font-family:Inter,ui-sans-serif,system-ui,sans-serif]">
      <AdminSidebar collapsed={collapsed} mobileOpen={mobileOpen} onClose={() => setMobileOpen(false)} />
      <div className={`min-h-screen transition-[margin] duration-300 md:ml-20 ${collapsed ? 'lg:ml-20' : 'lg:ml-64'}`}>
        <AdminNavbar collapsed={collapsed} onCollapse={() => setCollapsed(v => !v)} onMenu={() => setMobileOpen(true)} />
        <main className="mx-auto w-full max-w-[1600px] p-4 sm:p-6 lg:p-8">{children}</main>
      </div>
    </div>
  </>
}
