'use client'

export default function EmptyState({
  title,
  description,
  action,
  icon: Icon,
  tone = 'default',
}) {
  const toneStyles = {
    default: 'border-slate-200 bg-white text-slate-600',
    muted: 'border-violet-100 bg-violet-50 text-violet-700',
    danger: 'border-rose-100 bg-rose-50 text-rose-700',
  }

  return (
    <div className={`rounded-2xl border p-8 text-center shadow-sm ${toneStyles[tone] || toneStyles.default}`}>
      {Icon ? <Icon className="mx-auto h-10 w-10" /> : null}
      <h3 className="mt-4 text-lg font-semibold text-slate-900">{title}</h3>
      {description ? <p className="mt-2 text-sm text-slate-600">{description}</p> : null}
      {action ? <div className="mt-6">{action}</div> : null}
    </div>
  )
}
