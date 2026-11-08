'use client'

import { useRef, useState } from 'react'

export default function CreatorForm() {
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [phone, setPhone] = useState('')
  const [bio, setBio] = useState('')
  const [photos, setPhotos] = useState([null, null, null, null])
  const [status, setStatus] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const submissionInFlight = useRef(false)

  const validate = () => {
    if (!name.trim() || !email.trim()) return 'Name and email are required.'
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return 'Enter a valid email.'
    return null
  }

  const onSubmit = async (e) => {
    e.preventDefault()
    if (submissionInFlight.current) return
    const err = validate()
    if (err) return setStatus(err)
    submissionInFlight.current = true
    setIsSubmitting(true)
    setStatus('Submitting...')
    try {
      const formData = new FormData()
      formData.append('name', name)
      formData.append('email', email)
      formData.append('phone', phone)
      formData.append('bio', bio)
      photos.forEach((file) => {
        if (file instanceof File) formData.append('photos', file)
      })

      const res = await fetch('/api/creators/apply', {
        method: 'POST',
        body: formData,
      })

      let data = null
      try {
        data = await res.json()
      } catch {
        const fallbackText = await res.text().catch(() => '')
        data = { error: fallbackText || `Submission failed (${res.status})` }
      }

      if (res.ok && data?.ok === true && typeof data.id === 'string' && data.id) {
        setStatus('Application submitted — we will be in touch.')
        setName(''); setEmail(''); setPhone(''); setBio(''); setPhotos([null, null, null, null])
      } else {
        setStatus(data?.error || `The application was not saved. Please try again. (Error ${res.status})`)
      }
    } catch (err) {
      setStatus(err instanceof Error ? `Unable to submit your application: ${err.message}` : 'Unable to submit your application. Check your connection and try again.')
    } finally {
      submissionInFlight.current = false
      setIsSubmitting(false)
    }
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4" encType="multipart/form-data">
      <input className="w-full px-4 py-2 border rounded" placeholder="Full name" value={name} onChange={(e) => setName(e.target.value)} required />
      <input className="w-full px-4 py-2 border rounded" placeholder="Email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
      <input className="w-full px-4 py-2 border rounded" placeholder="Phone (optional)" value={phone} onChange={(e) => setPhone(e.target.value)} />
      <textarea className="w-full px-4 py-2 border rounded" placeholder="Short bio" value={bio} onChange={(e) => setBio(e.target.value)} />

      <div className="space-y-2">
        <label className="block text-sm font-medium text-slate-700">Upload photos</label>
        <p className="text-xs text-slate-500 mb-2">Choose up to 4 images from your device to show on your creator profile.</p>
        <div className="grid gap-3 sm:grid-cols-2">
          {photos.map((photo, index) => (
            <label key={index} className="flex flex-col gap-2 text-sm text-slate-700">
              <span>Photo {index + 1}</span>
              <input
                type="file"
                accept="image/*"
                className="w-full text-sm text-slate-700"
                onChange={(e) => {
                  const file = e.target.files?.[0] ?? null
                  const next = [...photos]
                  next[index] = file
                  setPhotos(next)
                }}
              />
            </label>
          ))}
        </div>
      </div>

      <button disabled={isSubmitting} className="px-4 py-2 bg-green-600 text-white rounded">{isSubmitting ? 'Submitting...' : 'Apply'}</button>
      {status && <p role={status.startsWith('Application submitted') ? 'status' : 'alert'} aria-live="polite" className="text-sm mt-2">{status}</p>}
    </form>
  )
}
