"use client"

import { useCallback, useEffect, useState } from "react"
import toast from "react-hot-toast"

export default function StoreAccessManager({ storeId, canGrant }) {
  const [access, setAccess] = useState([])
  const [vendorEmail, setVendorEmail] = useState("")
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)

  const loadAccess = useCallback(async () => {
    setLoading(true)
    try {
      const response = await fetch(`/api/admin/store-access?storeId=${encodeURIComponent(storeId)}`)
      const data = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(data.error || "Could not load store access")
      setAccess(data.access || [])
    } catch (error) {
      toast.error(error.message || "Could not load store access")
    } finally {
      setLoading(false)
    }
  }, [storeId])

  useEffect(() => {
    loadAccess()
  }, [loadAccess])

  const grantAccess = async (event) => {
    event.preventDefault()
    setSaving(true)
    try {
      const response = await fetch("/api/admin/store-access", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ storeId, vendorEmail }),
      })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(data.error || "Could not grant store access")
      setVendorEmail("")
      toast.success(`Access granted to ${data.access.user.email}`)
      await loadAccess()
    } catch (error) {
      toast.error(error.message || "Could not grant store access")
    } finally {
      setSaving(false)
    }
  }

  const revokeAccess = async (accessId) => {
    try {
      const response = await fetch("/api/admin/store-access", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ accessId }),
      })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(data.error || "Could not revoke store access")
      toast.success("Store access revoked")
      await loadAccess()
    } catch (error) {
      toast.error(error.message || "Could not revoke store access")
    }
  }

  return (
    <section className="w-full rounded-lg border border-slate-200 bg-white p-4 text-sm">
      <h3 className="font-semibold text-slate-800">Vendor store access</h3>
      <p className="mt-1 text-xs text-slate-600">
        Granted vendors can manage this store. Wallet, withdrawals, and landlord identity controls remain owner-only.
      </p>
      {canGrant ? (
        <form onSubmit={grantAccess} className="mt-3 flex flex-wrap gap-2">
          <label className="sr-only" htmlFor={`store-access-email-${storeId}`}>Vendor account email</label>
          <input
            id={`store-access-email-${storeId}`}
            type="email"
            autoComplete="email"
            required
            value={vendorEmail}
            onChange={(event) => setVendorEmail(event.target.value)}
            placeholder="Vendor account email"
            className="min-w-0 flex-1 rounded border border-slate-300 px-3 py-2 text-sm"
          />
          <button type="submit" disabled={saving} className="rounded bg-slate-800 px-3 py-2 text-xs font-semibold text-white disabled:opacity-50">
            {saving ? "Granting..." : "Grant access"}
          </button>
        </form>
      ) : (
        <p className="mt-3 text-xs text-amber-800">Approve and activate landlord verification before sharing this store.</p>
      )}
      <div className="mt-3 space-y-2">
        {loading ? <p className="text-xs text-slate-500">Loading authorized vendors...</p> : access.length ? access.map((item) => (
          <div key={item.id} className="flex flex-wrap items-center justify-between gap-2 rounded border border-slate-100 px-3 py-2">
            <span className="text-slate-700">{item.user.name || item.user.email} <span className="text-xs text-slate-500">({item.user.email})</span></span>
            <button type="button" onClick={() => revokeAccess(item.id)} className="text-xs font-medium text-red-700 hover:underline">
              Revoke
            </button>
          </div>
        )) : !loading ? <p className="text-xs text-slate-500">No vendors have access.</p> : null}
      </div>
    </section>
  )
}
