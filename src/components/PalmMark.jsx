import React from 'react'

// Pelepah sawit digambar dari satu lengkung tulang daun dan anak daun di kedua sisinya.
export function frondPath([x0, y0], [cx, cy], [x1, y1], leafLength, count = 22) {
  const round = (value) => value.toFixed(1)
  let path = ''
  for (let index = 1; index <= count; index += 1) {
    const t = index / count
    const x = (1 - t) ** 2 * x0 + 2 * (1 - t) * t * cx + t ** 2 * x1
    const y = (1 - t) ** 2 * y0 + 2 * (1 - t) * t * cy + t ** 2 * y1
    const angle = Math.atan2((1 - t) * (cy - y0) + t * (y1 - cy), (1 - t) * (cx - x0) + t * (x1 - cx))
    const length = leafLength * Math.sin(Math.PI * (0.16 + t * 0.74))
    for (const side of [-1, 1]) {
      const leaf = angle + side * (0.95 - t * 0.45)
      const tipX = x + Math.cos(leaf) * length
      const tipY = y + Math.sin(leaf) * length
      const bend = length * 0.09
      const midX = (x + tipX) / 2
      const midY = (y + tipY) / 2
      const offX = Math.cos(leaf + Math.PI / 2) * bend
      const offY = Math.sin(leaf + Math.PI / 2) * bend
      path += `M${round(x)} ${round(y)}Q${round(midX + offX)} ${round(midY + offY)} ${round(tipX)} ${round(tipY)}Q${round(midX - offX)} ${round(midY - offY)} ${round(x)} ${round(y)}Z`
    }
  }
  return path
}

const MARK = frondPath([7, 34], [10, 14], [32, 7], 13, 8)

export default function PalmMark({ className = '' }) {
  return <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gold-400 text-plantation-950 ${className}`} aria-hidden="true">
    <svg viewBox="0 0 40 40" className="h-7 w-7"><path d={MARK} fill="currentColor" /><path d="M7 34Q10 14 32 7" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" /></svg>
  </span>
}
