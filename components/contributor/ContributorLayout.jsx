'use client'
import { useState, createContext, useContext } from "react"
import ContributorSidebar from "./ContributorSidebar"

export const ContributorContext = createContext(null)

export function useContributor() {
  return useContext(ContributorContext)
}

export default function ContributorLayout({ children, initialProfile }) {
  const [profile, setProfile] = useState(initialProfile)
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false)

  if (!profile) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center">
        <div className="max-w-md mx-auto text-center px-4">
          <div className="w-16 h-16 bg-indigo-100 rounded-full flex items-center justify-center mx-auto mb-4">
            <span className="text-3xl">📚</span>
          </div>
          <h1 className="text-2xl font-bold text-slate-900 mb-2">Contributor Access Required</h1>
          <p className="text-slate-600 mb-6 text-sm">
            You need an approved Class Rep or Lecturer account to access the contributor portal.
          </p>
          <a
            href="/join-contributor"
            className="inline-flex items-center gap-2 bg-indigo-600 text-white px-6 py-3 rounded-xl font-bold text-sm hover:bg-indigo-700 transition"
          >
            Apply Now
          </a>
        </div>
      </div>
    )
  }

  return (
    <ContributorContext.Provider value={{ profile }}>
      <div className="dashboard-shell flex h-screen bg-slate-50 overflow-hidden text-slate-900">
        <ContributorSidebar
          user={{ name: profile.user?.name }}
          role={profile.role}
          collapsed={sidebarCollapsed}
          onToggle={() => setSidebarCollapsed((prev) => !prev)}
        />
        <div className="flex-1 overflow-y-auto">
          <main className="mx-auto w-full max-w-6xl p-4 sm:p-6 lg:p-10">{children}</main>
        </div>
      </div>
    </ContributorContext.Provider>
  )
}
