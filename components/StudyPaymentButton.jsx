'use client'

import { useState } from 'react'
import toast from 'react-hot-toast'

export default function StudyPaymentButton({ contributionId, price }) {
  const [method, setMethod] = useState('MPESA')
  const [phone, setPhone] = useState('')
  const [loading, setLoading] = useState(false)

  const startPayment = async () => {
    if (!phone.trim()) return toast.error('Enter your payment phone number')
    setLoading(true)
    try {
      const endpoint = method === 'MPESA' ? '/api/contributor/mpesa/checkout' : '/api/pesapal/contribution/checkout'
      const body = method === 'MPESA' ? { contributionId, phone } : { contributionId }
      const response = await fetch(endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(data.error || 'Payment could not be started')
      if (method === 'PESAPAL') window.location.assign(data.redirectUrl)
      else toast.success('M-Pesa prompt sent. Enter your PIN on your phone.')
    } catch (error) {
      toast.error(error.message)
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 space-y-3">
      <p className="font-semibold text-slate-900">Pay KES {Number(price).toLocaleString()} to unlock this PDF</p>
      <div className="flex gap-4 text-sm font-semibold text-slate-700">
        <label><input type="radio" checked={method === 'MPESA'} onChange={() => setMethod('MPESA')} /> M-Pesa</label>
        <label><input type="radio" checked={method === 'PESAPAL'} onChange={() => setMethod('PESAPAL')} /> Pesapal</label>
      </div>
      <input value={phone} onChange={(event) => setPhone(event.target.value)} placeholder="Payment phone, e.g. 2547XXXXXXXX" className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
      <button type="button" onClick={startPayment} disabled={loading} className="w-full rounded-lg bg-amber-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">
        {loading ? 'Starting payment...' : method === 'MPESA' ? 'Pay with M-Pesa' : 'Pay with Pesapal'}
      </button>
    </div>
  )
}
