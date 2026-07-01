"use client"
import { useEffect, useState } from 'react'

export default function NotificationsPageClient({ initial = [] }) {
  const [items, setItems] = useState(initial)

  useEffect(() => {
    let es
    try {
      es = new EventSource('/api/notifications/stream')
    } catch (e) {
      return
    }

    es.addEventListener('notification', (e) => {
      try {
        const n = JSON.parse(e.data)
        setItems((prev) => [n, ...prev])
      } catch (err) {}
    })

    es.onerror = () => {
      // EventSource will auto-reconnect
    }

    return () => { try { es.close() } catch (e) {} }
  }, [])

  // dedupe notifications by `id` to avoid duplicate React keys
  const uniqueItems = items.filter((v, i, a) => a.findIndex(t => t.id === v.id) === i)

  return (
    <div className="max-w-3xl mx-auto p-4">
      <h2 className="text-lg font-semibold mb-4">Notifications</h2>
      <div className="space-y-3">
        {items.length === 0 && <p className="text-sm text-slate-500">No notifications yet.</p>}
        {uniqueItems.map((n, i) => (
          <div key={`${n.id}-${i}`} className="p-3 border rounded bg-white">
            <div className="text-sm font-medium">{n.title}</div>
            <div className="text-xs text-slate-500">{new Date(n.createdAt).toLocaleString()}</div>
            <div className="text-sm mt-2 text-slate-700">{n.body}</div>
          </div>
        ))}
      </div>
    </div>
  )
}
