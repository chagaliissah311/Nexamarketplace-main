'use client'

import { useEffect } from "react"
import { useRouter } from "next/navigation"

export default function ContributorPayoutsPage() {
  const router = useRouter()

  useEffect(() => {
    router.replace("/contributor/dashboard")
  }, [router])

  return (
    <div className="max-w-2xl">
      <div className="mb-8">
        <h1 className="text-2xl font-bold text-slate-900">Payouts</h1>
        <p className="text-slate-600 mt-1 text-sm">Financial payouts are managed by the admin team.</p>
      </div>
      <div className="bg-white rounded-2xl border border-slate-200 p-6 sm:p-8 text-center text-sm text-slate-500">
        Contributors do not have access to financial payouts. If you have questions about earnings, please contact support.
      </div>
    </div>
  )
}
