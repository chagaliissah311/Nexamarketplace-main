'use client'
import { useState, useEffect } from 'react'
import Title from './Title'

const Newsletter = () => {
  const [config, setConfig] = useState(null)
  const [useFallback, setUseFallback] = useState(false)
  const [email, setEmail] = useState('')
  const [status, setStatus] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false) // FIX: Form lock state tracking

  useEffect(() => {
    fetch('/api/homepage')
      .then(async (r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`)
        const text = await r.text()
        if (!text) return null
        try {
          return JSON.parse(text)
        } catch {
          return null
        }
      })
      .then((data) => {
        setConfig(data)
        if (!data) setUseFallback(true)
      })
      .catch(() => setUseFallback(true))
  }, [])

  const newsletter = config?.newsletter || {
    title: "Join Newsletter",
    subtitle: "Subscribe today and unlock a world of entertainment! Get exclusive offers, the latest arrivals from top vendors, and insider updates on concerts, singing, drama, events, and more—delivered straight to your inbox every week.",
    buttonText: "Subscribe"
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (isSubmitting) return // Stop simultaneous submissions from duplicate clicks
    
    setIsSubmitting(true)
    setStatus('Subscribing...')
    
    try {
      const res = await fetch('/api/newsletter', {
        method: 'POST',
        headers: { 
          'Content-Type': 'application/json',
          // FIX: Add verification header matching current hostname window layout bounds
          'X-App-Client-Origin': window.location.origin 
        },
        body: JSON.stringify({ email: email.trim().toLowerCase() })
      })
      
      const data = await res.json()
      
      if (res.ok) {
        setStatus('Subscribed successfully!')
        setEmail('')
      } else {
        setStatus(data.error || 'Failed. Try again.')
      }
    } catch {
      setStatus('Network error. Please try again.')
    } finally {
      setIsSubmitting(false) // Unlock UI interface elements
    }
  }

  return (
    <div className='flex flex-col items-center mx-4 my-36'>
      <Title title={newsletter.title} description={newsletter.subtitle || newsletter.description} visibleButton={false} />
      <form onSubmit={handleSubmit} className='flex bg-slate-100 text-sm p-1 rounded-full w-full max-w-xl my-10 border-2 border-white ring ring-slate-200'>
        <input 
          className='flex-1 pl-5 outline-none disabled:opacity-50' 
          type="email" 
          placeholder='Enter your email address' 
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
          disabled={isSubmitting} // Disable field input during transmission
        />
        <button 
          type="submit" 
          disabled={isSubmitting}
          className='font-medium bg-orange-500 text-white px-7 py-3 rounded-full hover:scale-103 active:scale-95 transition disabled:bg-slate-400 disabled:scale-100'
        >
          {isSubmitting ? "Processing..." : newsletter.buttonText}
        </button>
      </form>
      {status && <p className='text-sm mt-2 text-slate-600'>{status}</p>}
    </div>
  )
}

export default Newsletter
