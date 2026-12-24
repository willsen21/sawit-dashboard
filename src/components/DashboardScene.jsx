import React from 'react'
import { frondPath } from './PalmMark'

const FRONDS = [
  [[640, -30], [470, 10], [330, 150], 78],
  [[650, -30], [560, 80], [500, 270], 82],
  [[660, -30], [680, 110], [690, 300], 74],
  [[630, -40], [430, -50], [230, 40], 66],
].map(([start, control, end, leaf]) => ({ leaves: frondPath(start, control, end, leaf, 26), rib: `M${start.join(' ')}Q${control.join(' ')} ${end.join(' ')}` }))

// Hiasan latar banner. Sengaja samar supaya tidak mengganggu tulisan di atasnya.
export default function DashboardScene() {
  return <div className="dashboard-scene pointer-events-none absolute inset-0 z-0 overflow-hidden" aria-hidden="true">
    <svg className="absolute right-0 top-0 h-full w-full sm:w-[80%]" viewBox="0 0 700 260" preserveAspectRatio="xMaxYMin slice">
      {FRONDS.map(({ leaves, rib }) => <g key={rib}><path d={leaves} fill="#3A6B58" /><path d={rib} fill="none" stroke="#5B8A74" strokeWidth="2" /></g>)}
    </svg>
  </div>
}
