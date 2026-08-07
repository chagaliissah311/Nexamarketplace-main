'use client'

import { useEffect, useState } from "react"

function formatDuration(ms) {
  if (ms <= 0) return { days: 0, hours: 0, minutes: 0, seconds: 0 }
  const totalSeconds = Math.floor(ms / 1000)
  const days = Math.floor(totalSeconds / 86400)
  const hours = Math.floor((totalSeconds % 86400) / 3600)
  const minutes = Math.floor((totalSeconds % 3600) / 60)
  const seconds = totalSeconds % 60
  return { days, hours, minutes, seconds }
}

export default function VotingCountdown({ poll, onStateChange }) {
  const [now, setNow] = useState(new Date())

  useEffect(() => {
    const interval = setInterval(() => setNow(new Date()), 1000)
    return () => clearInterval(interval)
  }, [])

  useEffect(() => {
    if (!poll || !onStateChange) return
    const startsAt = poll.startsAt ? new Date(poll.startsAt) : null
    const endsAt = poll.endsAt ? new Date(poll.endsAt) : null
    const isLive = poll.status === "OPEN" && startsAt && endsAt && now >= startsAt && now <= endsAt
    const isUpcoming = startsAt && now < startsAt
    const isEnded = endsAt && now > endsAt
    onStateChange({ isLive, isUpcoming, isEnded, poll })
  }, [poll, now, onStateChange])

  if (!poll) {
    return (
      <div className="bg-white border border-slate-200 rounded-2xl shadow p-6 text-center">
        <p className="text-slate-500">No active poll scheduled.</p>
      </div>
    )
  }

  const startsAt = poll.startsAt ? new Date(poll.startsAt) : null
  const endsAt = poll.endsAt ? new Date(poll.endsAt) : null
  const isLive = poll.status === "OPEN" && startsAt && endsAt && now >= startsAt && now <= endsAt
  const isUpcoming = startsAt && now < startsAt
  const isEnded = endsAt && now > endsAt

  if (isEnded) {
    return (
      <div className="bg-white border border-slate-200 rounded-2xl shadow p-6 text-center">
        <h2 className="text-2xl font-bold text-slate-900">{poll.title}</h2>
        <p className="text-slate-500 mt-1">Voting has ended</p>
        {endsAt && <p className="text-xs text-slate-400 mt-1">Ended {endsAt.toLocaleString()}</p>}
      </div>
    )
  }

  if (isUpcoming) {
    const diff = startsAt.getTime() - now.getTime()
    const { days, hours, minutes, seconds } = formatDuration(diff)
    return (
      <div className="bg-white border border-slate-200 rounded-2xl shadow p-6 text-center">
        <h2 className="text-2xl font-bold text-slate-900">{poll.title}</h2>
        <p className="text-slate-500 mt-1">Voting starts in</p>
        <div className="mt-4 flex items-center justify-center gap-4 text-3xl font-bold text-slate-900">
          <div className="text-center">
            <div>{days}</div>
            <div className="text-xs font-normal text-slate-400">days</div>
          </div>
          <span className="text-slate-300">:</span>
          <div className="text-center">
            <div>{String(hours).padStart(2, "0")}</div>
            <div className="text-xs font-normal text-slate-400">hours</div>
          </div>
          <span className="text-slate-300">:</span>
          <div className="text-center">
            <div>{String(minutes).padStart(2, "0")}</div>
            <div className="text-xs font-normal text-slate-400">mins</div>
          </div>
          <span className="text-slate-300">:</span>
          <div className="text-center">
            <div>{String(seconds).padStart(2, "0")}</div>
            <div className="text-xs font-normal text-slate-400">secs</div>
          </div>
        </div>
        {startsAt && <p className="text-xs text-slate-400 mt-3">Starts {startsAt.toLocaleString()}</p>}
      </div>
    )
  }

  const diff = endsAt.getTime() - now.getTime()
  const { days, hours, minutes, seconds } = formatDuration(diff)

  return (
    <div className="bg-white border border-green-200 rounded-2xl shadow p-6 text-center">
      <div className="inline-block px-3 py-1 bg-green-100 text-green-700 rounded-full text-xs font-semibold mb-3">🔴 LIVE</div>
      <h2 className="text-2xl font-bold text-slate-900">{poll.title}</h2>
      <p className="text-slate-500 mt-1">Voting ends in</p>
      <div className="mt-4 flex items-center justify-center gap-4 text-3xl font-bold text-slate-900">
        <div className="text-center">
          <div>{days}</div>
          <div className="text-xs font-normal text-slate-400">days</div>
        </div>
        <span className="text-slate-300">:</span>
        <div className="text-center">
          <div>{String(hours).padStart(2, "0")}</div>
          <div className="text-xs font-normal text-slate-400">hours</div>
        </div>
        <span className="text-slate-300">:</span>
        <div className="text-center">
          <div>{String(minutes).padStart(2, "0")}</div>
          <div className="text-xs font-normal text-slate-400">mins</div>
        </div>
        <span className="text-slate-300">:</span>
        <div className="text-center">
          <div>{String(seconds).padStart(2, "0")}</div>
          <div className="text-xs font-normal text-slate-400">secs</div>
        </div>
      </div>
      {endsAt && <p className="text-xs text-slate-400 mt-3">Ends {endsAt.toLocaleString()}</p>}
    </div>
  )
}
