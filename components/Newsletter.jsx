'use client'
import { useState, useEffect } from 'react'
import Title from './Title'

const Newsletter = () => {
  const [config, setConfig] = useState(null)
  const [useFallback, setUseFallback] = useState(false)

  useEffect(() => {
    fetch('/api/homepage')
      .then(r => r.ok ? r.json() : Promise.reject())
      .then(data => setConfig(data))
      .catch(() => setUseFallback(true))
  }, [])

  const newsletter = config?.newsletter || {
    title: "Join Newsletter",
    description: "Subscribe today and unlock a world of entertainment! Get exclusive offers, the latest arrivals from top vendors, and insider updates on concerts, singing, drama, events, and more—delivered straight to your inbox every week.",
    buttonText: "Subscribe"
  }

  return (
    <div className='flex flex-col items-center mx-4 my-36'>
      <Title title={newsletter.title} description={newsletter.description} visibleButton={false} />
      <div className='flex bg-slate-100 text-sm p-1 rounded-full w-full max-w-xl my-10 border-2 border-white ring ring-slate-200'>
        <input className='flex-1 pl-5 outline-none' type="text" placeholder='Enter your email address' />
        <button className='font-medium bg-green-500 text-white px-7 py-3 rounded-full hover:scale-103 active:scale-95 transition'>
          {newsletter.buttonText}
        </button>
      </div>
    </div>
  )
}

export default Newsletter