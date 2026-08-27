'use client'

import { useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import { useAuth } from "@clerk/nextjs"
import toast from "react-hot-toast"
import { GraduationCap, Users, Award, Clock, CheckCircle, XCircle } from "lucide-react"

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

export default function ContributorApplyPage() {
  const router = useRouter()
  const { userId } = useAuth()
  const [loading, setLoading] = useState(false)
  const [institutions, setInstitutions] = useState([])
  const [institutionsLoading, setInstitutionsLoading] = useState(true)
  const [mounted, setMounted] = useState(false)
  const [applicationStatus, setApplicationStatus] = useState(null)
  const [profile, setProfile] = useState(null)
  const [statusLoading, setStatusLoading] = useState(true)
  const [redirecting, setRedirecting] = useState(false)

  useEffect(() => {
    setMounted(true)
  }, [])

  const [formData, setFormData] = useState({
    role: "CLASS_REP",
    institution: "__institutions_loading__",
    department: "",
    studentId: "",
    staffId: "",
  })

  useEffect(() => {
    const loadInstitutions = async () => {
      try {
        const res = await fetch("/api/education/institutions")
        const data = await res.json()
        if (!res.ok) throw new Error(data.error || "Failed to load institutions")
        setInstitutions(data.institutions || [])
      } catch (error) {
        toast.error("Could not load available institutions. Please try again.")
      } finally {
        setInstitutionsLoading(false)
      }
    }

    loadInstitutions()
  }, [])

  useEffect(() => {
    const checkStatus = async () => {
      if (!userId) return
      try {
        const res = await fetch("/api/contributor/profile")
        const data = await res.json()
        if (res.ok) {
          const profileStatus = data.profile?.applicationStatus
          setProfile(data.profile || null)

          if (data.profile?.verified || profileStatus === "APPROVED") {
            if (typeof window !== "undefined") {
              window.localStorage.removeItem("contributorApplicationStatus")
            }
            setRedirecting(true)
            router.replace("/contributor/dashboard")
            return
          }

          if (typeof profileStatus === "string") {
            setApplicationStatus(profileStatus)
            if (typeof window !== "undefined") {
              window.localStorage.setItem("contributorApplicationStatus", profileStatus)
            }
          } else {
            setApplicationStatus(null)
          }
        }
      } catch (err) {
        console.error("Failed to load contributor status:", err)
      } finally {
        setStatusLoading(false)
      }
    }

    checkStatus()

    // Approval is not instant; avoid hammering the API while this tab is hidden.
    let pollInterval
    if (applicationStatus === "PENDING") {
      pollInterval = setInterval(() => {
        if (document.visibilityState === "visible") checkStatus()
      }, 30000)
    }

    return () => {
      if (pollInterval) clearInterval(pollInterval)
    }
  }, [userId, router, applicationStatus])

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (!mounted) return
    setLoading(true)

    try {
      const res = await fetch("/api/contributor/apply", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(formData),
      })

      const data = await parseJsonSafely(res)

      if (res.ok && !data._parseError) {
        toast.success("Application submitted! Awaiting approval.")
        setApplicationStatus("PENDING")
        if (typeof window !== "undefined") {
          window.localStorage.setItem("contributorApplicationStatus", "PENDING")
        }
      } else {
        if (data.applicationStatus === "PENDING") {
          setApplicationStatus("PENDING")
          if (typeof window !== "undefined") {
            window.localStorage.setItem("contributorApplicationStatus", "PENDING")
          }
          toast.success("Your application is already pending approval.")
        } else if (data.applicationStatus === "APPROVED") {
          toast.success("Your contributor account is already approved.")
          if (typeof window !== "undefined") {
            window.localStorage.removeItem("contributorApplicationStatus")
          }
          setRedirecting(true)
          router.replace("/contributor/dashboard")
          return
        } else if (data.applicationStatus === "REJECTED") {
          setApplicationStatus("REJECTED")
          if (typeof window !== "undefined") {
            window.localStorage.setItem("contributorApplicationStatus", "REJECTED")
          }
          toast.error(data.error || "Previous application was rejected. Submit again.")
        } else {
          toast.error("Application failed. Please try again.")
        }
      }
    } catch (err) {
      toast.error("Something went wrong")
    } finally {
      setLoading(false)
    }
  }

  if (statusLoading || redirecting) return <div className="min-h-screen flex items-center justify-center">Loading...</div>

  if (applicationStatus === "PENDING") {
    return (
      <div className="min-h-screen bg-slate-50 py-16 px-4">
        <div className="max-w-2xl mx-auto">
          <div className="text-center mb-10">
            <GraduationCap className="w-12 h-12 text-indigo-600 mx-auto mb-4" />
            <h1 className="text-3xl font-bold text-slate-900">Join the Contributor Portal</h1>
            <p className="mt-2 text-slate-600">Share knowledge, help students, and earn micro-commissions.</p>
          </div>

          <div className="bg-amber-50 border border-amber-200 rounded-2xl p-8 flex items-start gap-4">
            <Clock className="w-6 h-6 text-amber-600 shrink-0 mt-0.5" />
            <div>
              <h2 className="font-semibold text-amber-900">Application Under Review</h2>
              <p className="text-sm text-amber-700 mt-1">
                Your contributor application is pending admin approval. You&apos;ll be notified once verified.
              </p>
            </div>
          </div>
        </div>
      </div>
    )
  }

  if (applicationStatus === "REJECTED") {
    return (
      <div className="min-h-screen bg-slate-50 py-16 px-4">
        <div className="max-w-2xl mx-auto">
          <div className="text-center mb-10">
            <GraduationCap className="w-12 h-12 text-indigo-600 mx-auto mb-4" />
            <h1 className="text-3xl font-bold text-slate-900">Join the Contributor Portal</h1>
            <p className="mt-2 text-slate-600">Share knowledge, help students, and earn micro-commissions.</p>
          </div>

          <div className="bg-red-50 border border-red-200 rounded-2xl p-8 flex items-start gap-4 mb-8">
            <XCircle className="w-6 h-6 text-red-600 shrink-0 mt-0.5" />
            <div>
              <h2 className="font-semibold text-red-900">Previous Application Rejected</h2>
              <p className="text-sm text-red-700 mt-1">
                Your previous application was not approved. You may submit a new application with updated details below.
              </p>
            </div>
          </div>

          <form onSubmit={handleSubmit} className="bg-white rounded-2xl border border-slate-200 p-8 space-y-5">
            <div>
              <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-1">Role *</label>
              <select
                value={formData.role}
                onChange={(e) => setFormData({ ...formData, role: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-4 py-2.5 text-sm"
              >
                <option value="CLASS_REP">Class Representative</option>
                <option value="LECTURER">Lecturer</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-1">Institution *</label>
   <select
     required
     value={formData.institution}
     onChange={(e) => setFormData({ ...formData, institution: e.target.value })}
     disabled={institutionsLoading || institutions.length === 0}
     className="w-full rounded-xl border border-slate-200 px-4 py-2.5 text-sm disabled:bg-slate-50 disabled:text-slate-400"

              >
                <option value="">{institutionsLoading ? "Loading institutions..." : "Select your institution"}</option>
                {institutions.map((institution) => (
                  <option key={institution.id} value={institution.name}>{institution.name}</option>
                ))}
              </select>
              {!institutionsLoading && institutions.length === 0 && (
                <p className="mt-1 text-xs text-amber-700">No institutions are available yet. Please contact an administrator.</p>
              )}
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-1">Department</label>
              <input
                type="text"
                value={formData.department}
                onChange={(e) => setFormData({ ...formData, department: e.target.value })}
                placeholder="e.g. Computer Science"
                className="w-full rounded-xl border border-slate-200 px-4 py-2.5 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-1">
                {formData.role === "CLASS_REP" ? "Student ID" : "Staff ID"}
              </label>
              <input
                type="text"
                value={formData.role === "CLASS_REP" ? formData.studentId : formData.staffId}
                onChange={(e) =>
                  setFormData({
                    ...formData,
                    [formData.role === "CLASS_REP" ? "studentId" : "staffId"]: e.target.value,
                  })
                }
                placeholder={formData.role === "CLASS_REP" ? "SCT221-0000/2024" : "EMP/0000"}
                className="w-full rounded-xl border border-slate-200 px-4 py-2.5 text-sm"
              />
            </div>

            <button
              type="submit"
              disabled={loading || institutionsLoading || institutions.length === 0}
              className="w-full bg-indigo-600 text-white text-sm font-bold py-3 rounded-xl hover:bg-indigo-700 disabled:opacity-50 transition"
            >
              {loading ? "Submitting..." : "Submit New Application"}
            </button>
          </form>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-slate-50 py-16 px-4">
      <div className="max-w-2xl mx-auto">
        <div className="text-center mb-10">
          <GraduationCap className="w-12 h-12 text-indigo-600 mx-auto mb-4" />
          <h1 className="text-3xl font-bold text-slate-900">Join the Contributor Portal</h1>
          <p className="mt-2 text-slate-600">Share knowledge, help students, and earn micro-commissions.</p>
        </div>

        <div className="grid grid-cols-2 gap-4 mb-8">
          <div className="bg-white rounded-xl border border-slate-200 p-5">
            <Users className="w-6 h-6 text-indigo-600 mb-2" />
            <h3 className="font-semibold text-slate-900">Class Rep</h3>
            <p className="text-xs text-slate-500 mt-1">Upload notes, unit PDFs, and revision materials for your class.</p>
          </div>
          <div className="bg-white rounded-xl border border-slate-200 p-5">
            <Award className="w-6 h-6 text-indigo-600 mb-2" />
            <h3 className="font-semibold text-slate-900">Lecturer</h3>
            <p className="text-xs text-slate-500 mt-1">Publish approved course materials to an instant campus-wide audience.</p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="bg-white rounded-2xl border border-slate-200 p-8 space-y-5">
          <div>
            <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-1">Role *</label>
            <select
              value={formData.role}
              onChange={(e) => setFormData({ ...formData, role: e.target.value })}
              className="w-full rounded-xl border border-slate-200 px-4 py-2.5 text-sm"
            >
              <option value="CLASS_REP">Class Representative</option>
              <option value="LECTURER">Lecturer</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-1">Institution *</label>
  <select
    required
    value={formData.institution}
    onChange={(e) => setFormData({ ...formData, institution: e.target.value })}
    disabled={institutionsLoading || institutions.length === 0}
    className="w-full rounded-xl border border-slate-200 px-4 py-2.5 text-sm disabled:bg-slate-50 disabled:text-slate-400"

            >
              <option value="">{institutionsLoading ? "Loading institutions..." : "Select your institution"}</option>
              {institutions.map((institution) => (
                <option key={institution.slug || institution.name} value={institution.name}>{institution.name}</option>
              ))}
            </select>
            {!institutionsLoading && institutions.length === 0 && (
              <p className="mt-1 text-xs text-amber-700">No institutions are available yet. Please contact an administrator.</p>
            )}
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-1">Department</label>
            <input
              type="text"
              value={formData.department}
              onChange={(e) => setFormData({ ...formData, department: e.target.value })}
              placeholder="e.g. Computer Science"
              className="w-full rounded-xl border border-slate-200 px-4 py-2.5 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-1">
              {formData.role === "CLASS_REP" ? "Student ID" : "Staff ID"}
            </label>
            <input
              type="text"
              value={formData.role === "CLASS_REP" ? formData.studentId : formData.staffId}
              onChange={(e) =>
                setFormData({
                  ...formData,
                  [formData.role === "CLASS_REP" ? "studentId" : "staffId"]: e.target.value,
                })
              }
              placeholder={formData.role === "CLASS_REP" ? "SCT221-0000/2024" : "EMP/0000"}
              className="w-full rounded-xl border border-slate-200 px-4 py-2.5 text-sm"
            />
          </div>

          <button
            type="submit"
            disabled={loading || institutionsLoading || institutions.length === 0}
            className="w-full bg-indigo-600 text-white text-sm font-bold py-3 rounded-xl hover:bg-indigo-700 disabled:opacity-50 transition"
          >
            {loading ? "Submitting..." : "Submit Application"}
          </button>
        </form>
      </div>
    </div>
  )
}
