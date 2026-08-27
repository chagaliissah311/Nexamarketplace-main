'use client'

import { BadgeCheck, CheckCircle, Award, GraduationCap } from "lucide-react"

export function StoreVerifiedBadge({ verification, compact = false }) {
  if (verification?.identityStatus !== "APPROVED") return null

  const label = verification.profileType
    ? `Verified ${verification.profileType.toLowerCase()}`
    : "Verified"

  return (
    <span
      title="Identity reviewed by NexaAfriqa; not a transaction guarantee"
      aria-label={label}
      className={`inline-flex items-center gap-1 font-semibold text-blue-600 ${compact ? "text-xs" : "text-sm"}`}
    >
      <BadgeCheck className={compact ? "size-4 fill-blue-600 text-white" : "size-5 fill-blue-600 text-white"} aria-hidden="true" />
      <span>{label}</span>
    </span>
  )
}

export function VerifiedBadge({ role, verified, size = 16 }) {
  if (!verified) return null

  if (role === "LECTURER") {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-bold bg-amber-50 text-amber-700 border border-amber-200">
        <Award size={size} /> Official Lecturer Verified
      </span>
    )
  }

  return (
    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-bold bg-green-50 text-green-700 border border-green-200">
      <CheckCircle size={size} /> Verified Contributor
    </span>
  )
}

export function ContributorBadge({ role, size = 14 }) {
  if (role === "CLASS_REP") {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium bg-indigo-50 text-indigo-700 border border-indigo-200">
        <GraduationCap size={size} /> Class Rep
      </span>
    )
  }

  if (role === "LECTURER") {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium bg-violet-50 text-violet-700 border border-violet-200">
        <Award size={size} /> Lecturer
      </span>
    )
  }

  return null
}
