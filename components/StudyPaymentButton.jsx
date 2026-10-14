'use client'

import PaymentAvailability from "@/components/PaymentAvailability";
import { useCallback, useEffect, useRef, useState } from 'react'
import toast from 'react-hot-toast'

export default function StudyPaymentButton({ contributionId }) {
  const [loading, setLoading] = useState(false)
  const [phone, setPhone] = useState("")
  const [waitingForPayment, setWaitingForPayment] = useState(false)
  const pollTimer = useRef(null)
  const checkedReturn = useRef(false)
  const downloadStarted = useRef(false)
  const pollAttempts = useRef(0)

  const waitForPayment = useCallback(async () => {
    try {
      const response = await fetch(`/api/contributor/downloads/${contributionId}/status`, { cache: 'no-store' })
      const data = await response.json()
      if (response.ok && data.paid && !downloadStarted.current) {
        downloadStarted.current = true
        setWaitingForPayment(false)
        const downloadResponse = await fetch(`/api/contributor/downloads/${contributionId}?download=1`)
        if (!downloadResponse.ok) throw new Error('The PDF could not be downloaded')
        const blob = await downloadResponse.blob()
        const blobUrl = URL.createObjectURL(blob)
        const link = document.createElement('a')
        link.href = blobUrl
        link.download = `study-material-${contributionId}.pdf`
        document.body.appendChild(link)
        link.click()
        link.remove()
        setTimeout(() => URL.revokeObjectURL(blobUrl), 1000)
        toast.success('Payment confirmed. PDF downloaded.')
      } else {
        pollAttempts.current += 1
        if (pollAttempts.current >= 40) {
          setWaitingForPayment(false)
          toast.error('Payment confirmation is taking longer than expected. Check your purchases shortly.')
        }
      }
    } catch (error) {
      downloadStarted.current = false
      setWaitingForPayment(false)
      toast.error(error.message || 'The PDF could not be downloaded')
    }
  }, [contributionId])

  useEffect(() => {
    if (!checkedReturn.current) {
      checkedReturn.current = true
      const payment = new URLSearchParams(window.location.search).get('payment')
      if (payment === 'success' || payment === 'pending') setWaitingForPayment(true)
    }
    if (!waitingForPayment) return undefined
    waitForPayment()
    pollTimer.current = setInterval(() => {
      if (document.visibilityState === 'visible') waitForPayment()
    }, 5000)
    return () => clearInterval(pollTimer.current)
  }, [waitingForPayment, waitForPayment])

  const startPayment = async () => {
    setLoading(true)
    try {
      if (!phone.trim()) throw new Error("Enter the Kenyan phone number for the PayHero prompt.")
      const response = await fetch('/api/payhero/contribution/checkout', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ contributionId, phone: phone.trim() }) })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) {
        if (data.orderId) {
          setWaitingForPayment(true)
          toast.error("Payment may have started. We’re checking its status; don’t retry while it is pending.")
          return
        }
        throw new Error(data.error || 'Payment could not be started')
      }
      setWaitingForPayment(true)
    } catch (error) {
      toast.error(error.message)
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 space-y-3">
      <p className="font-semibold text-slate-900">Pay KES 10 to download this PDF</p>
      <input type="tel" inputMode="tel" autoComplete="tel" required aria-label="PayHero phone number" placeholder="PayHero phone number (0712 345 678)" value={phone} onChange={(event) => setPhone(event.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
      <p className="text-sm text-slate-600">Approve the PayHero STK prompt on your phone.</p>
      <PaymentAvailability><button type="button" onClick={startPayment} disabled={loading || waitingForPayment} className="w-full rounded-lg bg-amber-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">
        {loading ? 'Starting payment...' : waitingForPayment ? 'Waiting for payment...' : 'Pay with PayHero'}
      </button></PaymentAvailability>
    </div>
  )
}
