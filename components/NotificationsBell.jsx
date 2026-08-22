"use client"
import { useEffect, useState } from 'react'
import { Bell, ExternalLink, X } from 'lucide-react'
import Link from 'next/link'

export default function NotificationsBell() {
  const [items, setItems] = useState([])
  const [count, setCount] = useState(0)
  const [open, setOpen] = useState(false)

  const refreshNotifications = async () => {
    try {
      const res = await fetch('/api/notifications/list', { cache: 'no-store' })
      if (!res.ok) return
      const data = await res.json()
      const nextItems = Array.isArray(data.notifications) ? data.notifications : []
      const unreadItems = nextItems.filter((item) => !item.read && !item.isRead)
      setItems(nextItems)
      setCount(unreadItems.length)
    } catch (error) {
      // fail silently; the live SSE stream covers live updates and the page still works
    }
  }

  useEffect(() => {
    refreshNotifications()

    let es
    try {
      es = new EventSource('/api/notifications/stream')
    } catch (e) {
      return
    }

    es.addEventListener('notification', (event) => {
      try {
        const data = JSON.parse(event.data)
        setItems((prev) => [data, ...prev])
        const isUnread = !data.read && !data.isRead
        if (isUnread) {
          setCount((current) => current + 1)
        }
      } catch (error) {} 
    })

    es.onopen = () => {}
    es.onerror = () => {}

    return () => {
      try { es.close() } catch (error) {}
    }
  }, [])

  const unreadItems = items.filter((item) => !item.read && !item.isRead)

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((current) => !current)}
        className="relative inline-flex items-center gap-2 text-slate-600 hover:text-slate-800 transition-colors"
        aria-label="Open notifications"
      >
        <Bell size={18} />
        {count > 0 && (
          <span className="absolute -top-1 left-4 text-[10px] text-white bg-red-600 rounded-full px-1.5 py-0.5 font-semibold min-w-[18px] text-center">
            {count > 9 ? '9+' : count}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 top-12 z-50 w-[320px] rounded-xl border border-slate-200 bg-white shadow-xl">
          <div className="flex items-center justify-between border-b border-slate-100 px-3 py-2">
            <span className="text-sm font-semibold text-slate-700">Notifications</span>
            <button type="button" onClick={() => setOpen(false)} className="text-slate-400 hover:text-slate-600">
              <X size={14} />
            </button>
          </div>

          <div className="max-h-80 overflow-y-auto">
            {unreadItems.length === 0 ? (
              <div className="px-3 py-5 text-sm text-slate-500">No unread alerts right now.</div>
            ) : (
              unreadItems.map((item) => (
                <div key={item.id} className="border-b border-slate-100 px-3 py-3 last:border-b-0">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-sm font-medium text-slate-800">{item.title || 'New update'}</p>
                      <p className="mt-1 text-xs text-slate-600">{item.body || item.message || 'No message details'}</p>
                    </div>
                    {item.link && (
                      <a href={item.link} target="_blank" rel="noreferrer" className="mt-1 text-slate-500 hover:text-slate-700">
                        <ExternalLink size={14} />
                      </a>
                    )}
                  </div>
                  <div className="mt-2 text-[10px] text-slate-400">
                    {new Date(item.createdAt).toLocaleString()}
                  </div>
                </div>
              ))
            )}
          </div>

          <div className="border-t border-slate-100 px-3 py-2 text-center">
            <Link href="/notifications" className="text-xs font-medium text-slate-600 hover:text-slate-800" onClick={() => setOpen(false)}>
              View all notifications
            </Link>
          </div>
        </div>
      )}
    </div>
  )
}
