'use client'

import { useEffect, useState } from 'react'
import Loading from '@/components/Loading'
import toast from 'react-hot-toast'

export default function AdminCreatorsPage() {
  const [applications, setApplications] = useState([])
  const [loading, setLoading] = useState(true)
  const [savingId, setSavingId] = useState(null)

  const fetchApplications = async () => {
    setLoading(true)
    try {
      const res = await fetch('/api/admin/creators')
      const text = await res.text()
      const data = JSON.parse(text)
      setApplications(data.applications || [])
    } catch (err) {
      toast.error('Failed to load creator applications')
      setApplications([])
    } finally {
      setLoading(false)
    }
  }

  const updateStatus = async (applicationId, status) => {
    setSavingId(applicationId)
    try {
      const res = await fetch('/api/admin/creators', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ applicationId, status }),
      })

      const data = await res.json()
      if (!res.ok) {
        toast.error(data.error || 'Unable to update application')
        return
      }

      setApplications((prev) =>
        prev.map((item) =>
          item.id === applicationId ? { ...item, status, reviewedBy: data.application.reviewedBy, reviewedAt: data.application.reviewedAt } : item
        )
      )
      toast.success(`Application ${status}`)
    } catch (error) {
      toast.error('Error updating application')
    } finally {
      setSavingId(null)
    }
  }

  useEffect(() => {
    fetchApplications()
  }, [])

  if (loading) return <Loading />

  return (
    <div className="text-slate-500 mb-28">
      <h1 className="text-2xl">Creator <span className="text-slate-800 font-medium">Applications</span></h1>
      <p className="text-sm text-slate-600 mt-2">Review pending creator applications and approve or reject requests.</p>

      {applications.length ? (
        <div className="mt-6 space-y-4">
          {applications.map((app) => (
            <div key={app.id} className="bg-white border border-slate-200 rounded-lg shadow-sm p-5">
              <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                <div className="space-y-2">
                  <div className="flex flex-wrap gap-2 items-center">
                    <span className="text-sm font-semibold text-slate-900">{app.name}</span>
                    <span className="text-xs px-2 py-1 rounded-full bg-slate-100 text-slate-600">{app.status}</span>
                  </div>
                  <p className="text-sm text-slate-600">{app.email}</p>
                  {app.phone && <p className="text-sm text-slate-600">{app.phone}</p>}
                  <p className="text-sm text-slate-500">Submitted {new Date(app.createdAt).toLocaleString()}</p>
                  {app.reviewedAt && <p className="text-sm text-slate-500">Reviewed {new Date(app.reviewedAt).toLocaleString()}</p>}
                </div>
                <div className="flex flex-col gap-2 sm:flex-row">
                  {!['approved', 'rejected'].includes(app.status) && (
                    <button
                      type="button"
                      onClick={() => updateStatus(app.id, 'approved')}
                      disabled={savingId === app.id}
                      className="rounded-md bg-green-600 px-4 py-2 text-white hover:bg-green-700 disabled:opacity-50"
                    >
                      Approve
                    </button>
                  )}
                  {!['approved', 'rejected'].includes(app.status) && (
                    <button
                      type="button"
                      onClick={() => updateStatus(app.id, 'rejected')}
                      disabled={savingId === app.id}
                      className="rounded-md bg-red-600 px-4 py-2 text-white hover:bg-red-700 disabled:opacity-50"
                    >
                      Reject
                    </button>
                  )}
                  {['approved', 'rejected'].includes(app.status) && (
                    <button
                      type="button"
                      onClick={() => updateStatus(app.id, 'pending')}
                      disabled={savingId === app.id}
                      className="rounded-md bg-yellow-500 px-4 py-2 text-white hover:bg-yellow-600 disabled:opacity-50"
                    >
                      Reset to Pending
                    </button>
                  )}
                </div>
              </div>

              <div className="mt-4 text-sm text-slate-700 space-y-3">
                <p><span className="font-semibold">Bio:</span> {app.bio || 'No bio provided'}</p>
                <p><span className="font-semibold">Portfolio:</span> {Array.isArray(app.portfolio) ? app.portfolio.join(', ') : app.portfolio || 'N/A'}</p>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="mt-12 rounded-lg border border-dashed border-slate-300 bg-slate-50 p-10 text-center text-slate-500">
          No creator applications found.
        </div>
      )}
    </div>
  )
}
