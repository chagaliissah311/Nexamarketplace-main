'use client'

import { useState } from 'react'

export default function StoreVideoPlayer({ video, title }) {
  const [failed, setFailed] = useState(false)
  return (
    <div>
      <div className={`${video.type === 'tiktok' ? 'mx-auto aspect-[9/16] w-full max-w-sm' : 'aspect-video'} overflow-hidden rounded-2xl bg-slate-950`}>
        {video.type === 'youtube' || video.type === 'tiktok' ? (
          <iframe src={video.src} title={title} loading="lazy" className="h-full w-full border-0"
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
            referrerPolicy="strict-origin-when-cross-origin" allowFullScreen />
        ) : failed ? (
          <p role="status" className="flex h-full items-center justify-center p-6 text-center text-sm text-white">This video could not be loaded. Try opening the original video below.</p>
        ) : (
          <video src={video.src} aria-label={title} controls playsInline preload="none" className="h-full w-full" onError={() => setFailed(true)} />
        )}
      </div>
      <a href={video.url} target="_blank" rel="noopener noreferrer" className="mt-3 inline-block text-sm font-medium text-violet-700 hover:underline">Open original video ↗</a>
    </div>
  )
}
