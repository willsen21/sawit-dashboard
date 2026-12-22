import React from 'react'
import { ArrowUpRight } from 'lucide-react'

export default function StatCard({ label, value, numericValue, formatValue, sub, trend, tone = 'default', onClick, icon, loading = false }) {
  const toneClasses = { default: 'text-ink-900', gold: 'text-gold-600', danger: 'text-red-700' }
  const accentClass = tone === 'gold' ? 'stat-card-gold' : tone === 'danger' ? 'stat-card-danger' : ''
  const displayValue = typeof formatValue === 'function' && Number.isFinite(numericValue) ? formatValue(numericValue) : value

  return <button type="button" onClick={onClick} className={`stat-card ${accentClass} card p-5 text-left ${onClick ? 'stat-card-action cursor-pointer hover:border-plantation-700/35' : 'cursor-default'}`} aria-busy={loading}>
    <div className="flex items-center justify-between gap-3"><p className="text-sm font-medium text-ink-500">{label}</p>{icon ? <span className={`flex h-9 w-9 items-center justify-center rounded-xl ${tone === 'gold' ? 'bg-gold-400/15 text-gold-600' : 'bg-plantation-700/10 text-plantation-700'}`}>{icon}</span> : onClick && <span className="flex h-7 w-7 items-center justify-center rounded-full bg-plantation-700/8 text-plantation-700"><ArrowUpRight size={14} /></span>}</div>
    {loading ? <span className="mt-2 block h-8 w-3/5 animate-pulse rounded bg-plantation-900/10" aria-label="Memuat angka" /> : <p className={`font-display text-[28px] leading-tight mt-1.5 ${toneClasses[tone]}`}>{displayValue}</p>}
    {(sub || trend) && !loading && <div className="mt-2 flex items-center gap-2 text-xs">{trend !== undefined && trend !== null && <span className={trend >= 0 ? 'text-plantation-700' : 'text-red-600'}>{trend >= 0 ? '▲' : '▼'} {Math.abs(trend).toFixed(1)}%</span>}{sub && <span className="text-ink-500">{sub}</span>}</div>}
  </button>
}
