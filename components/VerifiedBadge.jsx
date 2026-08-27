'use client'

import { BadgeCheck, CheckCircle, Award, GraduationCap } from "lucide-react"

const badgeBase = "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-bold"

export function StoreVerifiedBadge({ verification, compact = false }) {
  if (verification?.identityStatus !== "APPROVED") return null

  const label = verification.profileType
    ? `Verified ${verification.profileType.toLowerCase()}`
    : "Verified"

  return (
    <span
      title="Identity reviewed by NexaAfriqa; not a transaction guarantee"
      aria-label={label}
      className={`${badgeBase} border-blue-200 bg-blue-50 text-blue-700 ${compact ? "text-xs" : "text-sm"}`}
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
      <span className={`${badgeBase} border-blue-200 bg-blue-50 text-blue-700`}>
        <Award size={size} /> Official Lecturer Verified
      </span>
    )
  }

  return (
    <span className={`${badgeBase} border-blue-200 bg-blue-50 text-blue-700`}>
      <CheckCircle size={size} /> Verified Contributor
    </span>
  )
}

export function ContributorBadge({ role, size = 14 }) {
  if (role === "CLASS_REP") {
    return (
      <span className={`${badgeBase} border-violet-200 bg-violet-50 font-medium text-violet-700`}>
        <GraduationCap size={size} /> Class Rep
      </span>
    )
  }

  if (role === "LECTURER") {
    return (
      <span className={`${badgeBase} border-violet-200 bg-violet-50 font-medium text-violet-700`}>
        <Award size={size} /> Lecturer
      </span>
    )
  }

  return null
}
