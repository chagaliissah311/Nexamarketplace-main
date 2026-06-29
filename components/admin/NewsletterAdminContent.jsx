'use client'

import { useState, useEffect } from 'react'
import { Trash2, Mail } from 'lucide-react'

export default function NewsletterAdminContent() {
  const [subscribers, setSubscribers] = useState([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    fetch('/api/admin/newsletter')
      .then(r => r.ok ? r.json() : Promise.reject())
      .then(data => {
        setSubscribers(data.subscribers || [])
        setLoading(false)
      })
      .catch(() => setLoading(false))
  }, [])

  const handleDelete = async (email) => {
    if (!confirm(`Remove ${email}?`)) return
    await fetch('/api/admin/newsletter', {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email })
    })
    setSubscribers(prev => prev.filter(s => s !== email))
  }

  if (loading) return <div className="p-8">Loading subscribers...</div>

  return (
    <div className="text-slate-500 p-8">
      <h1 className="text-2xl font-bold text-slate-900 mb-2">Newsletter Subscribers</h1>
      <p className="text-sm text-slate-500 mb-6">{subscribers.length} total subscribers</p>

      {subscribers.length === 0 ? (
        <p className="text-slate-500">No subscribers yet.</p>
      ) : (
        <div className="border border-slate-200 rounded-lg overflow-hidden">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 border-b border-slate-200">
              <tr>
                <th className="p-3 font-medium text-slate-700">#</th>
                <th className="p-3 font-medium text-slate-700">Email</th>
                <th className="p-3 font-medium text-slate-700 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {subscribers.map((email, idx) => (
                <tr key={email} className="hover:bg-slate-50/50">
                  <td className="p-3 text-slate-500">{idx + 1}</td>
                  <td className="p-3 flex items-center gap-2 text-slate-700">
                    <Mail size={16} className="text-slate-400" />
                    {email}
                  </td>
                  <td className="p-3 text-right">
                    <button
                      onClick={() => handleDelete(email)}
                      className="text-red-500 hover:text-red-700 transition"
                    >
                      <Trash2 size={18} />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
