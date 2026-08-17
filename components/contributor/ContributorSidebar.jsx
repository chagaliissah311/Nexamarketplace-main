'use client'
import { useState } from "react"
import { usePathname } from "next/navigation"
import Link from "next/link"
import Image from "next/image"
import {
  LayoutDashboard,
  Upload,
  FileText,
  Wallet,
  GraduationCap,
  BookOpen,
  LogOut,
  ChevronLeft,
  ChevronRight,
} from "lucide-react"
import { assets } from "@/assets/assets"

const ContributorSidebar = ({ user, role, collapsed, onToggle }) => {
  const pathname = usePathname()

  const links = [
    { name: "Dashboard", href: "/contributor/dashboard", icon: LayoutDashboard },
    { name: "Upload Material", href: "/contributor/upload", icon: Upload },
    { name: "My Contributions", href: "/contributor/contributions", icon: FileText },
    { name: "Study Hub", href: "/study", icon: BookOpen },
    { name: "Payouts", href: "/contributor/payouts", icon: Wallet },
  ]

  const roleLabel = role === "LECTURER" ? "Lecturer" : "Class Representative"

  return (
    <div
      className={`flex flex-col border-r border-slate-200 bg-white transition-all duration-300 ${
        collapsed ? "w-[72px]" : "w-64"
      }`}
    >
      {/* Logo */}
      <div className="flex items-center gap-3 px-4 py-5 border-b border-slate-100">
        <div className="relative shrink-0">
          <Image
            src={assets.NEXA_LOGO}
            alt="NexaAfriqa"
            width={36}
            height={36}
            className="rounded-lg"
          />
        </div>
        {!collapsed && (
          <div className="leading-tight">
            <p className="font-bold text-slate-900 text-sm">NexaAfriqa</p>
            <p className="text-[10px] font-semibold text-green-600">Contributor Portal</p>
          </div>
        )}
      </div>

      {/* Nav */}
      <nav className="flex-1 overflow-y-auto py-4 px-2 space-y-1">
        {links.map((link) => {
          const isActive = pathname === link.href || pathname.startsWith(link.href + "/")
          const Icon = link.icon
          return (
            <Link
              key={link.href}
              href={link.href}
              className={`relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm transition ${
                isActive
                  ? "bg-indigo-50 text-indigo-700 font-medium"
                  : "text-slate-600 hover:bg-slate-50"
              }`}
            >
              {isActive && (
                <span className="absolute left-0 top-2 bottom-2 w-1 bg-indigo-600 rounded-r-full" />
              )}
              <Icon size={18} className="shrink-0" />
              {!collapsed && <span>{link.name}</span>}
            </Link>
          )
        })}
      </nav>

      {/* User */}
      <div className="border-t border-slate-100 p-3">
        <div className={`flex items-center gap-3 rounded-xl bg-slate-50 p-2.5 ${collapsed ? "justify-center" : ""}`}>
          <div className="w-9 h-9 rounded-full bg-indigo-100 text-indigo-700 flex items-center justify-center text-sm font-bold shrink-0">
            {user?.name?.[0]?.toUpperCase() || "U"}
          </div>
          {!collapsed && (
            <div className="min-w-0">
              <p className="text-sm font-medium text-slate-900 truncate">{user?.name}</p>
              <p className="text-[11px] text-slate-500 truncate">{roleLabel}</p>
            </div>
          )}
        </div>

        {/* Collapse toggle */}
        <button
          onClick={onToggle}
          className="mt-2 w-full flex items-center justify-center gap-1 text-xs text-slate-400 hover:text-slate-600 py-1.5 rounded-lg hover:bg-slate-50 transition"
        >
          {collapsed ? <ChevronRight size={14} /> : <ChevronLeft size={14} />}
          {!collapsed && <span>Collapse</span>}
        </button>
      </div>
    </div>
  )
}

export default ContributorSidebar
