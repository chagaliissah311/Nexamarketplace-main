'use client'

import { useEffect, useState } from "react"
import toast from "react-hot-toast"
import { CheckCircle, XCircle, Clock, FileText, User } from "lucide-react"

export default function AdminContributorsPage() {
  const [applications, setApplications] = useState([])
  const [profiles, setProfiles] = useState([])
  const [contributions, setContributions] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [tab, setTab] = useState("applications")
  const [actionId, setActionId] = useState(null)

  useEffect(() => {
    loadData()
  }, [tab])

  async function loadData() {
    setLoading(true)
    setError(null)
    try {
      const res = await fetch("/api/admin/contributors", { cache: "no-store" })
      const data = await res.json()
      if (res.ok) {
        console.log("Loaded contributor data:", data)
        setApplications(data.applications || [])
        setProfiles(data.profiles || [])
        setContributions(data.contributions || [])
      } else {
        const errorMsg = data.error || "Failed to load contributor data"
        console.error("API error:", errorMsg)
        setError(errorMsg)
        toast.error(errorMsg)
      }
    } catch (err) {
      console.error("Failed to load contributor data:", err)
      setError(err.message || "Something went wrong")
      toast.error("Something went wrong while loading contributor data")
    } finally {
      setLoading(false)
    }
  }

  const handleApprove = async (applicationId) => {
    setActionId(applicationId)
    try {
      const res = await fetch("/api/admin/contributors", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ applicationId, action: "APPROVE" }),
      })
      if (res.ok) {
        toast.success("Application approved")
        loadData()
      } else {
        const data = await res.json()
        toast.error(data.error || "Failed to approve")
      }
    } catch (err) {
      toast.error("Something went wrong")
    } finally {
      setActionId(null)
    }
  }

  const handleReject = async (applicationId) => {
    const reason = prompt("Rejection reason:")
    if (!reason) return
    setActionId(applicationId)
    try {
      const res = await fetch("/api/admin/contributors", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ applicationId, action: "REJECT", reason }),
      })
      if (res.ok) {
        toast.success("Application rejected")
        loadData()
      } else {
        const data = await res.json()
        toast.error(data.error || "Failed to reject")
      }
    } catch (err) {
      toast.error("Something went wrong")
    } finally {
      setActionId(null)
    }
  }

  const handleContributionStatus = async (contributionId, status) => {
    setActionId(contributionId)
    try {
      const res = await fetch("/api/admin/contributors", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ contributionId, status }),
      })
      if (res.ok) {
        toast.success(`Contribution ${status.toLowerCase()}`)
        loadData()
      } else {
        toast.error("Failed to update contribution")
      }
    } catch (err) {
      toast.error("Something went wrong")
    } finally {
      setActionId(null)
    }
  }

  const getStatusBadge = (status) => {
    const styles = {
      PENDING: "bg-amber-50 text-amber-700 border-amber-200",
      APPROVED: "bg-green-50 text-green-700 border-green-200",
      REJECTED: "bg-red-50 text-red-700 border-red-200",
      ARCHIVED: "bg-slate-50 text-slate-700 border-slate-200",
      FLAGGED: "bg-orange-50 text-orange-700 border-orange-200",
    }
    return (
      <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium border ${styles[status] || styles.PENDING}`}>
        {status}
      </span>
    )
  }

  if (loading) return <div className="min-h-screen flex items-center justify-center">Loading...</div>

  if (error) {
    return (
      <div className="min-h-screen bg-slate-50 py-10 px-4">
        <div className="max-w-7xl mx-auto">
          <div className="bg-red-50 border border-red-200 rounded-2xl p-6">
            <h2 className="text-lg font-semibold text-red-900">Error Loading Data</h2>
            <p className="text-red-700 mt-2">{error}</p>
            <button
              onClick={() => loadData()}
              className="mt-4 px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700"
            >
              Retry
            </button>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-slate-50 py-10 px-4">
      <div className="max-w-7xl mx-auto">
        <h1 className="text-3xl font-bold text-slate-900 mb-8">Contributor Management</h1>

        <div className="flex gap-4 mb-6 border-b border-slate-200">
          <button
            onClick={() => setTab("applications")}
            className={`px-4 py-2 text-sm font-medium border-b-2 transition ${tab === "applications" ? "border-indigo-600 text-indigo-600" : "border-transparent text-slate-600 hover:text-slate-900"}`}
          >
            Applications ({applications.length})
          </button>
          <button
            onClick={() => setTab("contributions")}
            className={`px-4 py-2 text-sm font-medium border-b-2 transition ${tab === "contributions" ? "border-indigo-600 text-indigo-600" : "border-transparent text-slate-600 hover:text-slate-900"}`}
          >
            Contributions ({contributions.length})
          </button>
          <button
            onClick={() => setTab("profiles")}
            className={`px-4 py-2 text-sm font-medium border-b-2 transition ${tab === "profiles" ? "border-indigo-600 text-indigo-600" : "border-transparent text-slate-600 hover:text-slate-900"}`}
          >
            Verified Profiles ({profiles.length})
          </button>
        </div>

        {tab === "applications" && (
          <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
            {applications.length === 0 ? (
              <div className="p-12 text-center text-slate-500">No contributor applications yet.</div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm text-left text-slate-600">
                  <thead className="bg-slate-50 text-slate-700 text-xs uppercase tracking-wider">
                    <tr>
                      <th className="px-4 py-3">Applicant</th>
                      <th className="px-4 py-3">Role</th>
                      <th className="px-4 py-3">Institution</th>
                      <th className="px-4 py-3">ID / Staff ID</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {applications.map((app) => (
                      <tr key={app.id} className="hover:bg-slate-50">
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-2">
                            <User size={16} className="text-slate-400" />
                            <div>
                              <p className="font-medium text-slate-900">{app.user?.name || "—"}</p>
                              <p className="text-xs text-slate-500">{app.user?.email}</p>
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-3 text-xs">{app.role}</td>
                        <td className="px-4 py-3 text-xs">{app.institution || "—"}</td>
                        <td className="px-4 py-3 text-xs">{app.studentId || app.staffId || "—"}</td>
                        <td className="px-4 py-3">{getStatusBadge(app.status)}</td>
                        <td className="px-4 py-3 text-right">
                          {app.status === "PENDING" && (
                            <div className="flex items-center justify-end gap-2">
                              <button
                                onClick={() => handleApprove(app.id)}
                                disabled={actionId === app.id}
                                className="p-1.5 hover:bg-green-50 text-green-600 rounded"
                                title="Approve"
                              >
                                <CheckCircle size={16} />
                              </button>
                              <button
                                onClick={() => handleReject(app.id)}
                                disabled={actionId === app.id}
                                className="p-1.5 hover:bg-red-50 text-red-600 rounded"
                                title="Reject"
                              >
                                <XCircle size={16} />
                              </button>
                            </div>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {tab === "contributions" && (
          <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
            <div className="p-4 border-b border-slate-100">
              <p className="text-sm text-slate-600">Review and moderate contributor uploads.</p>
            </div>
            {contributions.length === 0 ? (
              <div className="p-12 text-center text-slate-500">No contributor materials yet.</div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm text-left text-slate-600">
                  <thead className="bg-slate-50 text-slate-700 text-xs uppercase tracking-wider">
                    <tr>
                      <th className="px-4 py-3">Contribution</th>
                      <th className="px-4 py-3">Contributor</th>
                      <th className="px-4 py-3">Course</th>
                      <th className="px-4 py-3">Downloads</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {contributions.map((contribution) => (
                      <tr key={contribution.id} className="hover:bg-slate-50">
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-2">
                            <FileText size={16} className="text-slate-400" />
                            <div>
                              <p className="font-medium text-slate-900">{contribution.title}</p>
                              <p className="text-xs text-slate-500">{contribution.institution || contribution.contributor?.ContributorProfile?.institution || "Not set"}</p>
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-3 text-xs">{contribution.contributor?.name || "Unknown"}<br />{contribution.contributor?.email}</td>
                        <td className="px-4 py-3 text-xs">{[contribution.courseCode, contribution.courseName].filter(Boolean).join(" — ") || "Not specified"}</td>
                        <td className="px-4 py-3 text-xs">{contribution.downloads}</td>
                        <td className="px-4 py-3">{getStatusBadge(contribution.status)}</td>
                        <td className="px-4 py-3 text-right">
                          {contribution.status === "PENDING" ? (
                            <div className="flex items-center justify-end gap-2">
                              <button onClick={() => handleContributionStatus(contribution.id, "APPROVED")} disabled={actionId === contribution.id} className="p-1.5 hover:bg-green-50 text-green-600 rounded" title="Approve material"><CheckCircle size={16} /></button>
                              <button onClick={() => handleContributionStatus(contribution.id, "REJECTED")} disabled={actionId === contribution.id} className="p-1.5 hover:bg-red-50 text-red-600 rounded" title="Reject material"><XCircle size={16} /></button>
                            </div>
                          ) : <span className="text-xs text-slate-500">{contribution.contributor?.ContributorProfile?.role || "Contributor"}</span>}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {tab === "profiles" && (
          <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
            {profiles.length === 0 ? (
              <div className="p-12 text-center text-slate-500">No verified contributor profiles yet.</div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm text-left text-slate-600">
                  <thead className="bg-slate-50 text-slate-700 text-xs uppercase tracking-wider">
                    <tr>
                      <th className="px-4 py-3">Contributor</th>
                      <th className="px-4 py-3">Role</th>
                      <th className="px-4 py-3">Institution</th>
                      <th className="px-4 py-3">Verified</th>
                      <th className="px-4 py-3">Commission</th>
                      <th className="px-4 py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {profiles.map((profile) => (
                      <tr key={profile.id} className="hover:bg-slate-50">
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-2">
                            <User size={16} className="text-slate-400" />
                            <div>
                              <p className="font-medium text-slate-900">{profile.user?.name}</p>
                              <p className="text-xs text-slate-500">{profile.user?.email}</p>
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-3 text-xs">{profile.role}</td>
                        <td className="px-4 py-3 text-xs">{profile.institution || "—"}</td>
                        <td className="px-4 py-3">
                          {profile.verified ? (
                            <span className="inline-flex items-center gap-1 text-green-700 text-xs font-medium">
                              <CheckCircle size={14} /> Yes
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-amber-700 text-xs font-medium">
                              <Clock size={14} /> Pending
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-xs">{Number(profile.commissionRate) * 100}%</td>
                        <td className="px-4 py-3 text-right">
                          <span className="text-xs text-slate-500">{profile._count?.contributions || 0} uploads</span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
