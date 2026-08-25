'use client'

import { useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import Link from "next/link"
import toast from "react-hot-toast"
import {
  Upload,
  FileText,
  Download,
  BookOpen,
  Clock,
  CheckCircle,
} from "lucide-react"
import { useContributor } from "@/components/contributor/ContributorLayout"

async function parseJsonSafely(response) {
  const text = await response.text()
  if (!text) return {}
  try {
    return JSON.parse(text)
  } catch (err) {
    console.warn("Failed to parse JSON response", { status: response.status, statusText: response.statusText, text })
    return { _parseError: true, _rawText: text }
  }
}

export default function ContributorDashboardPage() {
  const router = useRouter()
  const { profile } = useContributor()
  const [loading, setLoading] = useState(true)
  const [stats, setStats] = useState({
    contributions: profile?._meta?.totalContributions || 0,
    downloads: profile?._meta?.totalDownloads || 0,
  })
  const [topDownloads, setTopDownloads] = useState(profile?._meta?.topDownloads || [])
  const [applicationStatus, setApplicationStatus] = useState(profile?.applicationStatus || null)

  useEffect(() => {
    const load = async () => {
      try {
        const profileRes = await fetch("/api/contributor/profile", { cache: "no-store" })
        const profileData = await parseJsonSafely(profileRes)

        if (profileRes.ok && !profileData._parseError) {
          setApplicationStatus(profileData.profile?.applicationStatus)
          setStats({
            contributions: profileData.profile?._meta?.totalContributions || 0,
            downloads: profileData.profile?._meta?.totalDownloads || 0,
          })
          setTopDownloads(profileData.profile?._meta?.topDownloads || [])
        }
      } catch (err) {
        console.error("Failed to load contributor profile:", err)
      } finally {
        setLoading(false)
      }
    }

    load()
  }, [])

  if (loading) return <div className="flex items-center justify-center py-20">Loading...</div>

  const isPending = applicationStatus === "PENDING"

  const statCards = [
    { label: "Contributions", value: stats.contributions, icon: FileText, href: "/contributor/contributions" },
    { label: "Total Downloads", value: stats.downloads, icon: Download, href: "/contributor/contributions" },
  ]

  return (
    <div className="max-w-6xl">
      {isPending && (
        <div className="mb-8 bg-amber-50 border border-amber-200 rounded-2xl p-6 flex items-start gap-4">
          <Clock className="w-6 h-6 text-amber-600 shrink-0 mt-0.5" />
          <div>
            <h2 className="font-semibold text-amber-900">Application Under Review</h2>
            <p className="text-sm text-amber-700 mt-1">
              Your contributor application is pending admin approval. You’ll be notified once verified.
            </p>
          </div>
        </div>
      )}

      <div className="flex items-center justify-between mb-8">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Dashboard</h1>
          <p className="text-slate-600 mt-1 text-sm">
            {profile?.role === "CLASS_REP" ? "Class Representative" : "Lecturer"} Portal
          </p>
        </div>
        {!isPending && (
          <Link
            href="/contributor/upload"
            className="inline-flex items-center gap-2 bg-indigo-600 text-white px-5 py-2.5 rounded-xl font-bold text-sm hover:bg-indigo-700 transition"
          >
            <Upload size={16} /> Upload
          </Link>
        )}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
        {statCards.map((card) => (
          <Link
            key={card.label}
            href={card.href}
            className="bg-white rounded-xl border border-slate-200 p-5 hover:shadow-md transition"
          >
            <div className="flex items-center justify-between mb-3">
              <card.icon className="w-5 h-5 text-indigo-600" />
              <span className="text-xs font-medium text-slate-500">{card.label}</span>
            </div>
            <p className="text-2xl font-bold text-slate-900">{card.value}</p>
          </Link>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-white rounded-xl border border-slate-200 p-6">
          <h2 className="text-lg font-bold text-slate-900 mb-4">Quick Actions</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Link href="/contributor/upload" className="flex items-center gap-3 p-4 rounded-lg border border-slate-100 hover:border-indigo-200 hover:bg-indigo-50 transition">
              <Upload className="w-5 h-5 text-indigo-600" />
              <div>
                <p className="font-semibold text-slate-900 text-sm">Upload Material</p>
                <p className="text-xs text-slate-500">PDF notes, slides, past papers</p>
              </div>
            </Link>
            <Link href="/contributor/contributions" className="flex items-center gap-3 p-4 rounded-lg border border-slate-100 hover:border-indigo-200 hover:bg-indigo-50 transition">
              <FileText className="w-5 h-5 text-indigo-600" />
              <div>
                <p className="font-semibold text-slate-900 text-sm">My Contributions</p>
                <p className="text-xs text-slate-500">View and manage uploads</p>
              </div>
            </Link>
            <Link href="/study" className="flex items-center gap-3 p-4 rounded-lg border border-slate-100 hover:border-indigo-200 hover:bg-indigo-50 transition">
              <BookOpen className="w-5 h-5 text-indigo-600" />
              <div>
                <p className="font-semibold text-slate-900 text-sm">Study Hub</p>
                <p className="text-xs text-slate-500">Browse all verified materials</p>
              </div>
            </Link>
          </div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-6">
          <h2 className="text-lg font-bold text-slate-900 mb-4">Profile Status</h2>
          <div className="space-y-3">
            <div className="flex items-center justify-between text-sm">
              <span className="text-slate-600">Role</span>
              <span className="font-medium text-slate-900">{profile?.role}</span>
            </div>
            <div className="flex items-center justify-between text-sm">
              <span className="text-slate-600">Institution</span>
              <span className="font-medium text-slate-900">{profile?.institution || "—"}</span>
            </div>
            <div className="flex items-center justify-between text-sm">
              <span className="text-slate-600">Department</span>
              <span className="font-medium text-slate-900">{profile?.department || "—"}</span>
            </div>
            <div className="flex items-center justify-between text-sm">
              <span className="text-slate-600">Verified</span>
              {profile?.verified ? (
                <span className="inline-flex items-center gap-1 text-green-700 font-medium">
                  <CheckCircle size={14} /> Yes
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 text-amber-700 font-medium">
                  <Clock size={14} /> Pending
                </span>
              )}
            </div>
            <div className="flex items-center justify-between text-sm">
              <span className="text-slate-600">Commission</span>
              <span className="font-medium text-slate-900">{Number(profile?.commissionRate || 0) * 100}%</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
