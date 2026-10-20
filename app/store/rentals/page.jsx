'use client'

import Image from "next/image"
import { useEffect, useRef, useState } from "react"
import Link from "next/link"
import { Plus } from "lucide-react"
import Loading from "@/components/Loading"
import { toast } from "react-hot-toast"
import clientLogger from '@/lib/clientLogger'

const FOURTEEN_DAYS_MS = 14 * 24 * 60 * 60 * 1000

function updatedLabel(value) {
    if (!value) return "Not updated yet"
    const date = new Date(value)
    if (Number.isNaN(date.getTime())) return "Not updated yet"
    return date.toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })
}

function isStale(value) {
    return !value || Date.now() - new Date(value).getTime() > FOURTEEN_DAYS_MS
}

function statusFor(rental) {
    if (rental.availabilityPaused) return { label: "Paused", style: "bg-amber-100 text-amber-800" }
    if (rental.isAvailable === false) return { label: "Listing unavailable", style: "bg-slate-100 text-slate-700" }
    if (!Number.isInteger(rental.totalUnits) || !Number.isInteger(rental.availableUnits)) return { label: "Set availability", style: "bg-slate-100 text-slate-700" }
    if (rental.availableUnits === 0) return { label: "Fully taken", style: "bg-red-100 text-red-700" }
    return { label: "Available", style: "bg-green-100 text-green-700" }
}

export default function StoreRentals() {
    const [rentals, setRentals] = useState([])
    const [loading, setLoading] = useState(true)
    const [updatingIds, setUpdatingIds] = useState(() => new Set())
    const [errors, setErrors] = useState({})
    const [countDrafts, setCountDrafts] = useState({})
    const [setupDrafts, setSetupDrafts] = useState({})
    const inputRefs = useRef({})

    const fetchRentals = async () => {
        setLoading(true)
        try {
            const res = await fetch("/api/store/rentals", { cache: "no-store" })
            const data = await res.json()
            if (!res.ok) throw new Error(data.error || "Failed to load rental properties")
            setRentals(data.rentals ?? [])
        } catch (error) {
            clientLogger.error("Rentals fetch error:", error)
            toast.error(error.message || "Failed to load rental properties")
        } finally {
            setLoading(false)
        }
    }

    const updateAvailability = async (rental, action, payload = {}, optimistic = {}) => {
        if (updatingIds.has(rental.id)) return
        const previous = rental
        const requestedAt = new Date().toISOString()
        setErrors((current) => ({ ...current, [rental.id]: "" }))
        setUpdatingIds((current) => new Set(current).add(rental.id))
        setRentals((current) => current.map((item) => item.id === rental.id ? { ...item, ...optimistic } : item))

        try {
            const res = await fetch("/api/store/rentals/availability", {
                method: "PATCH",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ rentalId: rental.id, action, ...payload }),
            })
            const data = await res.json().catch(() => ({}))
            if (!res.ok) throw new Error(data.error || "Could not update availability")
            setRentals((current) => current.map((item) => item.id === rental.id
                ? { ...item, ...data.rental, availabilityUpdatedAt: data.rental?.availabilityUpdatedAt || requestedAt }
                : item))
            setCountDrafts((current) => ({ ...current, [rental.id]: undefined }))
            setSetupDrafts((current) => ({ ...current, [rental.id]: undefined }))
            return true
        } catch (error) {
            clientLogger.error("Rental availability update error:", error)
            setRentals((current) => current.map((item) => item.id === rental.id ? previous : item))
            setErrors((current) => ({ ...current, [rental.id]: error.message || "Failed to update availability" }))
            return false
        } finally {
            setUpdatingIds((current) => {
                const next = new Set(current)
                next.delete(rental.id)
                return next
            })
        }
    }

    const adjustCount = (rental, action) => {
        const next = rental.availableUnits + (action === "INCREMENT" ? 1 : -1)
        updateAvailability(rental, action, {}, { availableUnits: next, availabilityUpdatedAt: new Date().toISOString() })
    }

    const saveCount = (rental) => {
        const raw = countDrafts[rental.id]
        if (raw === undefined || raw === String(rental.availableUnits)) return
        const value = Number(raw)
        if (!Number.isSafeInteger(value) || value < 0 || value > rental.totalUnits) {
            setErrors((current) => ({ ...current, [rental.id]: `Enter a whole number from 0 to ${rental.totalUnits}.` }))
            setCountDrafts((current) => ({ ...current, [rental.id]: String(rental.availableUnits) }))
            return
        }
        updateAvailability(rental, "SET_AVAILABLE", { value }, { availableUnits: value, availabilityUpdatedAt: new Date().toISOString() })
    }

    const configureInventory = (rental) => {
        const draft = setupDrafts[rental.id] || {}
        const totalUnits = Number(draft.totalUnits)
        const availableUnits = Number(draft.availableUnits)
        if (!Number.isSafeInteger(totalUnits) || totalUnits < 1 || totalUnits > 10000 ||
            !Number.isSafeInteger(availableUnits) || availableUnits < 0 || availableUnits > totalUnits) {
            setErrors((current) => ({ ...current, [rental.id]: "Enter a total from 1 to 10000 and available units between 0 and that total." }))
            return
        }
        updateAvailability(rental, "CONFIGURE", { totalUnits, availableUnits }, {
            totalUnits,
            availableUnits,
            availabilityUpdatedAt: new Date().toISOString(),
        })
    }

    const markAllTaken = (rental) => {
        if (!window.confirm(`Mark all ${rental.totalUnits} units of ${rental.name} as taken?`)) return
        updateAvailability(rental, "SET_AVAILABLE", { value: 0 }, { availableUnits: 0, availabilityUpdatedAt: new Date().toISOString() })
    }

    const togglePause = (rental) => {
        updateAvailability(rental, "PAUSE", { value: !rental.availabilityPaused }, { availabilityPaused: !rental.availabilityPaused })
    }

    const toggleExistingListingStatus = async (rental) => {
        if (updatingIds.has(rental.id)) return
        const nextAvailability = !rental.isAvailable
        setErrors((current) => ({ ...current, [rental.id]: "" }))
        setUpdatingIds((current) => new Set(current).add(rental.id))
        setRentals((current) => current.map((item) => item.id === rental.id ? { ...item, isAvailable: nextAvailability } : item))
        try {
            const res = await fetch("/api/store/rentals", {
                method: "PATCH",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ rentalId: rental.id, isAvailable: nextAvailability }),
            })
            const data = await res.json().catch(() => ({}))
            if (!res.ok) throw new Error(data.error || "Could not update marketplace status")
        } catch (error) {
            clientLogger.error("Existing rental status update error:", error)
            setRentals((current) => current.map((item) => item.id === rental.id ? rental : item))
            setErrors((current) => ({ ...current, [rental.id]: error.message || "Failed to update marketplace status" }))
        } finally {
            setUpdatingIds((current) => {
                const next = new Set(current)
                next.delete(rental.id)
                return next
            })
        }
    }

    const confirmCurrent = (rental) => {
        updateAvailability(rental, "CONFIRM_CURRENT", {}, { availabilityUpdatedAt: new Date().toISOString() })
    }

    useEffect(() => {
        fetchRentals()
    }, [])

    if (loading) return <Loading />

    return (
        <main className="max-w-4xl pb-10">
            <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div>
                    <h1 className="text-2xl text-slate-500">
                        Kenyan Rental Houses & <span className="font-medium text-slate-800">Management</span>
                    </h1>
                    <p className="mt-1 text-sm text-slate-500">Keep your available unit counts current for prospective tenants.</p>
                </div>
                <Link
                    href="/store/rentals/new"
                    className="inline-flex min-h-11 items-center justify-center gap-2 self-start rounded-md bg-green-600 px-4 py-2 text-xs font-medium text-white shadow-xs transition-colors hover:bg-green-700 sm:self-auto"
                >
                    <Plus size={14} className="stroke-[2.5]" />
                    List New Property
                </Link>
                <Link href="/store/rentals/stays" className="inline-flex min-h-11 items-center justify-center rounded-md border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-700 shadow-xs hover:bg-slate-50">Manage short stays</Link>
            </div>

            {rentals.length === 0 ? (
                <p className="rounded-xl border border-slate-200 bg-white p-5 text-slate-500">No managed rental housing properties found.</p>
            ) : (
                <div className="grid grid-cols-1 gap-4">
                    {rentals.map((rental) => {
                        const busy = updatingIds.has(rental.id)
                        const status = statusFor(rental)
                        const configured = Number.isInteger(rental.totalUnits) && Number.isInteger(rental.availableUnits)
                        return (
                            <article key={rental.id} data-testid={`rental-card-${rental.id}`} aria-busy={busy} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:p-5">
                                <div className="flex items-start gap-3">
                                    <Image
                                        src={rental.images?.[0] || "/placeholder-media.png"}
                                        alt=""
                                        width={72}
                                        height={72}
                                        className="h-16 w-16 shrink-0 rounded-xl border border-slate-100 bg-slate-50 object-cover sm:h-20 sm:w-20"
                                    />
                                    <div className="min-w-0 flex-1">
                                        <div className="flex flex-wrap items-start justify-between gap-2">
                                            <div className="min-w-0">
                                                <h2 className="truncate font-bold text-slate-800">{rental.name || "Unnamed rental"}</h2>
                                                <p className="mt-1 text-xs text-slate-500">{rental.location || "Location not specified"} · Ksh {rental.price || 0}/month</p>
                                            </div>
                                            <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${status.style}`}>{status.label}</span>
                                        </div>
                                        {configured ? (
                                            <p className="mt-3 text-base font-semibold text-slate-800">
                                                {rental.availableUnits} of {rental.totalUnits} units available
                                            </p>
                                        ) : (
                                            <p className="mt-3 text-sm font-semibold text-amber-800">Availability not set for this existing listing</p>
                                        )}
                                        <p className="mt-1 text-xs text-slate-500">Last updated: {updatedLabel(rental.availabilityUpdatedAt)}</p>
                                    </div>
                                </div>

                                {configured ? (
                                    <div className="mt-4 space-y-3 border-t border-slate-100 pt-4">
                                        <div className="flex flex-wrap items-center gap-2">
                                            <button
                                                type="button"
                                                aria-label={`Decrease available units for ${rental.name}`}
                                                disabled={busy || rental.availableUnits <= 0}
                                                onClick={() => adjustCount(rental, "DECREMENT")}
                                                className="h-11 w-11 rounded-xl border border-slate-200 text-xl font-semibold text-slate-700 disabled:opacity-40"
                                            >−</button>
                                            <label className="sr-only" htmlFor={`available-${rental.id}`}>Available units for {rental.name}</label>
                                            <input
                                                ref={(node) => { inputRefs.current[rental.id] = node }}
                                                id={`available-${rental.id}`}
                                                aria-label={`Available units for ${rental.name}`}
                                                type="number"
                                                min="0"
                                                max={rental.totalUnits}
                                                step="1"
                                                inputMode="numeric"
                                                value={countDrafts[rental.id] ?? String(rental.availableUnits)}
                                                disabled={busy}
                                                onChange={(event) => setCountDrafts((current) => ({ ...current, [rental.id]: event.target.value }))}
                                                onBlur={() => saveCount(rental)}
                                                onKeyDown={(event) => { if (event.key === "Enter") event.currentTarget.blur() }}
                                                className="h-11 w-24 rounded-xl border border-slate-200 px-3 text-center text-base font-semibold text-slate-800 focus:border-green-600 focus:outline-none focus:ring-2 focus:ring-green-100"
                                            />
                                            <span className="text-sm text-slate-500">available</span>
                                            <button
                                                type="button"
                                                aria-label={`Increase available units for ${rental.name}`}
                                                disabled={busy || rental.availableUnits >= rental.totalUnits}
                                                onClick={() => adjustCount(rental, "INCREMENT")}
                                                className="h-11 w-11 rounded-xl border border-slate-200 text-xl font-semibold text-slate-700 disabled:opacity-40"
                                            >+</button>
                                            <button
                                                type="button"
                                                disabled={busy || rental.availableUnits === 0}
                                                onClick={() => markAllTaken(rental)}
                                                className="min-h-11 rounded-xl border border-red-200 px-3 text-sm font-semibold text-red-700 hover:bg-red-50 disabled:opacity-40"
                                            >Mark all taken</button>
                                        </div>
                                        {rental.availabilityUpdatedAt && isStale(rental.availabilityUpdatedAt) && (
                                            <div className="flex flex-col gap-2 rounded-xl bg-amber-50 p-3 text-sm text-amber-950 sm:flex-row sm:items-center sm:justify-between">
                                                <p>Is this still accurate?</p>
                                                <div className="flex flex-wrap gap-2">
                                                    <button type="button" disabled={busy} onClick={() => confirmCurrent(rental)} className="min-h-10 rounded-lg bg-white px-3 font-semibold text-amber-900 ring-1 ring-amber-200 disabled:opacity-50">
                                                        Yes, still {rental.availableUnits}
                                                    </button>
                                                    <button type="button" onClick={() => inputRefs.current[rental.id]?.focus()} className="min-h-10 rounded-lg px-3 font-semibold text-amber-900 underline underline-offset-2">
                                                        Update
                                                    </button>
                                                </div>
                                            </div>
                                        )}
                                    </div>
                                ) : (
                                    <div className="mt-4 space-y-3 border-t border-slate-100 pt-4">
                                        <p className="text-sm text-slate-600">Set the total comparable homes and how many are available. No count has been assumed for this older listing.</p>
                                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                                            <label className="text-xs font-semibold text-slate-600">
                                                Total units
                                                <input
                                                    type="number" min="1" max="10000" step="1" inputMode="numeric"
                                                    value={setupDrafts[rental.id]?.totalUnits ?? ""}
                                                    onChange={(event) => setSetupDrafts((current) => ({ ...current, [rental.id]: { ...current[rental.id], totalUnits: event.target.value } }))}
                                                    className="mt-1 h-11 w-full rounded-xl border border-slate-200 px-3 text-base text-slate-800"
                                                />
                                            </label>
                                            <label className="text-xs font-semibold text-slate-600">
                                                Units available now
                                                <input
                                                    type="number" min="0" max="10000" step="1" inputMode="numeric"
                                                    value={setupDrafts[rental.id]?.availableUnits ?? ""}
                                                    onChange={(event) => setSetupDrafts((current) => ({ ...current, [rental.id]: { ...current[rental.id], availableUnits: event.target.value } }))}
                                                    className="mt-1 h-11 w-full rounded-xl border border-slate-200 px-3 text-base text-slate-800"
                                                />
                                            </label>
                                        </div>
                                        <button type="button" disabled={busy} onClick={() => configureInventory(rental)} className="min-h-11 w-full rounded-xl bg-green-600 px-4 text-sm font-semibold text-white hover:bg-green-700 disabled:opacity-50 sm:w-auto">
                                            {busy ? "Saving…" : "Save availability"}
                                        </button>
                                    </div>
                                )}

                                <div className="mt-4 flex flex-col gap-2 border-t border-slate-100 pt-4 sm:flex-row sm:items-center sm:justify-between">
                                    <button
                                        type="button"
                                        role="switch"
                                        aria-checked={Boolean(rental.availabilityPaused)}
                                        aria-label={`Pause listing: ${rental.name}`}
                                        disabled={busy}
                                        onClick={() => togglePause(rental)}
                                        className={`flex min-h-11 items-center justify-between gap-4 rounded-xl border px-3 text-sm font-semibold sm:justify-start ${rental.availabilityPaused ? "border-amber-300 bg-amber-50 text-amber-900" : "border-slate-200 text-slate-700"} disabled:opacity-50`}
                                    >
                                        <span>{rental.availabilityPaused ? "Listing paused" : "Pause listing"}</span>
                                        <span aria-hidden="true" className={`relative h-6 w-11 rounded-full transition-colors ${rental.availabilityPaused ? "bg-amber-500" : "bg-slate-300"}`}>
                                            <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform ${rental.availabilityPaused ? "translate-x-5" : "translate-x-0.5"}`} />
                                        </span>
                                    </button>
                                    <Link href={`/rentals/${rental.id}`} className="inline-flex min-h-11 items-center text-sm font-semibold text-green-700 underline underline-offset-2">View public listing</Link>
                                </div>
                                <details className="mt-3 rounded-lg border border-slate-100 px-3 py-2">
                                    <summary className="cursor-pointer text-xs font-semibold text-slate-600">Existing marketplace status</summary>
                                    <div className="mt-2 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                                        <p className="text-xs text-slate-500">This existing setting is kept separate from unit counts and pause controls.</p>
                                        <button type="button" disabled={busy} onClick={() => toggleExistingListingStatus(rental)} className="min-h-10 rounded-lg border border-slate-200 px-3 text-xs font-semibold text-slate-700 disabled:opacity-50">
                                            {rental.isAvailable ? "Mark Occupied" : "Mark Vacant"}
                                        </button>
                                    </div>
                                </details>
                                {errors[rental.id] && <p role="alert" className="mt-3 rounded-lg bg-red-50 p-3 text-sm text-red-700">{errors[rental.id]}</p>}
                                {busy && <p role="status" className="mt-2 text-xs text-slate-500">Saving availability…</p>}
                            </article>
                        )
                    })}
                </div>
            )}
        </main>
    )
}
