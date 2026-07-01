"use client"
import { useEffect, useState } from 'react'
import { Bell } from 'lucide-react'
import Link from 'next/link'

export default function NotificationsBell() {
  const [count, setCount] = useState(0)
  const [items, setItems] = useState([])

  useEffect(() => {
    let es
    try {
      es = new EventSource('/api/notifications/stream')
    } catch (e) {
      return
    }

    es.addEventListener('notification', (e) => {
      try {
        const data = JSON.parse(e.data)
        setItems((prev) => [data, ...prev])
        setCount((c) => c + 1)
      } catch (err) { }
    })

    es.onopen = () => {}
    es.onerror = () => {
      // EventSource will try to reconnect automatically
    }

    return () => {
      try { es.close() } catch (e) {}
    }
  }, [])

  return (
    <Link href="/notifications" className="relative inline-flex items-center gap-2 text-slate-600 hover:text-slate-800 transition-colors">
      <Bell size={18} />
      <span className="sr-only">Notifications</span>
      {count > 0 && (
        <span className="absolute -top-1 left-4 text-[10px] text-white bg-red-600 rounded-full px-1.5 py-0.5 font-semibold">{count}</span>
      )}
    </Link>
  )
}
