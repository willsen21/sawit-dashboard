import React from 'react'
import { ChevronRight } from 'lucide-react'

const TONES = { default: 'text-plantation-950', gold: 'text-gold-700', danger: 'text-red-700' }

export default function StatCard({ label, value, numericValue, formatValue, sub, tone = 'default', onClick, icon, loading = false }) {
  const displayValue = typeof formatValue === 'function' && Number.isFinite(numericValue) ? formatValue(numericValue) : value
  const Tag = onClick ? 'button' : 'div'

  return <Tag {...(onClick ? { type: 'button', onClick } : {})} className={`stat-card card flex min-w-0 flex-col p-4 text-left sm:p-5 ${onClick ? 'stat-card-action group' : ''}`} aria-busy={loading}>
    <span className="flex w-full min-w-0 items-center gap-2 text-ink-600">{icon && <span className="hidden shrink-0 text-plantation-600 sm:block">{icon}</span>}<span className="min-w-0 flex-1 text-xs font-medium leading-snug sm:text-sm">{label}</span>{onClick && <ChevronRight size={16} className="shrink-0 text-ink-400 transition-transform group-hover:translate-x-0.5 group-hover:text-plantation-700" />}</span>
    {loading ? <span className="mt-3 block h-7 w-3/5 animate-pulse rounded bg-plantation-900/10 sm:h-8" aria-label="Memuat angka" /> : <span className={`stat-value mt-2 block font-display font-medium leading-tight ${TONES[tone]}`}>{displayValue}</span>}
    {sub && !loading && <span className="mt-2 block text-xs leading-relaxed text-ink-500">{sub}</span>}
  </Tag>
}
