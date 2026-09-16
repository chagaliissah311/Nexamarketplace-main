'use client'
import { useState } from 'react'
import Image from "next/image"
import { useHomepageConfig } from '@/hooks/useHomepageConfig'
import newsletterImage from "@/assets/service_img9.jpeg"

const Newsletter = () => {
  const { config } = useHomepageConfig()
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [status, setStatus] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)

  const newsletter = config?.newsletter || {
    title: "Join Our Growing Community",
    subtitle: "Stay connected with your community sector through dedicated hubs designed for your specific needs.",
    buttonText: "Submit"
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (isSubmitting) return

    setIsSubmitting(true)
    setStatus('Submitting...')

    try {
      const res = await fetch('/api/subscribe', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-App-Client-Origin': window.location.origin
        },
        body: JSON.stringify({ name: name.trim(), email: email.trim().toLowerCase() })
      })

      const data = await res.json()

      if (res.ok) {
        setStatus('Subscribed successfully!')
        setName('')
        setEmail('')
      } else {
        setStatus(data.error || 'Failed. Try again.')
      }
    } catch {
      setStatus('Network error. Please try again.')
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <section className="relative py-20">
      <div className="absolute inset-0">
        <Image
          src={newsletterImage}
          alt="Newsletter background"
          fill
          sizes="100vw"
          className="object-cover"
        />
        <div className="absolute inset-0 bg-black/50" />
      </div>
      <div className="relative z-10 max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
        <h2 className="text-3xl md:text-4xl font-bold text-white mb-4">
          {newsletter.title}
        </h2>
        <p className="text-gray-200 mb-8 max-w-xl mx-auto">
          {newsletter.subtitle}
        </p>
        <form onSubmit={handleSubmit} className="flex flex-col sm:flex-row gap-3 max-w-2xl mx-auto bg-white/10 backdrop-blur-sm p-3 sm:p-4 rounded-2xl border border-white/20 shadow-lg">
          <input
            className="flex-1 px-4 py-3 rounded-lg border border-slate-300 bg-white text-slate-900 placeholder:text-slate-500 shadow-sm outline-none focus:ring-2 focus:ring-purple-500 focus:border-purple-500 disabled:opacity-50"
            type="text"
            placeholder="Name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
            disabled={isSubmitting}
          />
          <input
            className="flex-1 px-4 py-3 rounded-lg border border-slate-300 bg-white text-slate-900 placeholder:text-slate-500 shadow-sm outline-none focus:ring-2 focus:ring-purple-500 focus:border-purple-500 disabled:opacity-50"
            type="email"
            placeholder="Email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
            disabled={isSubmitting}
          />
          <button
            type="submit"
            disabled={isSubmitting}
            className="bg-purple-600 hover:bg-purple-700 text-white font-medium px-8 py-3 rounded-lg transition disabled:bg-gray-400 disabled:cursor-not-allowed whitespace-nowrap shadow-md"
          >
            {isSubmitting ? "Processing..." : newsletter.buttonText}
          </button>
        </form>
        {status && <p className="text-sm mt-4 text-gray-200">{status}</p>}
      </div>
    </section>
  )
}

export default Newsletter
