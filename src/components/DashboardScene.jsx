import React from 'react'

export default function DashboardScene() {
  return <div className="dashboard-scene pointer-events-none absolute inset-0 z-0 overflow-hidden" aria-hidden="true">
    <svg className="absolute inset-y-0 right-0 h-full w-full sm:w-[72%]" viewBox="0 0 900 360" preserveAspectRatio="xMidYMid slice">
      <defs>
        <linearGradient id="sceneGround" x1="0" y1="0" x2="1" y2="1"><stop stopColor="#315847" stopOpacity=".12"/><stop offset="1" stopColor="#071A13" stopOpacity=".7"/></linearGradient>
        <linearGradient id="stoneShade" x1="0" y1="0" x2="1" y2="1"><stop stopColor="#B9C4B9"/><stop offset="1" stopColor="#63756A"/></linearGradient>
        <linearGradient id="fruitShade" x1="0" y1="0" x2="1" y2="1"><stop stopColor="#F2C35C"/><stop offset="1" stopColor="#B96F22"/></linearGradient>
      </defs>
      <path d="M0 294 Q190 258 360 294 T900 270 V360 H0Z" fill="url(#sceneGround)"/>
      <g opacity=".74" transform="translate(515 42)">
        <path d="M125 142 Q126 85 118 30" fill="none" stroke="#B99860" strokeWidth="10" strokeLinecap="round"/>
        <path d="M120 51 Q58 5 12 22 Q67 33 120 62 M121 50 Q159 0 207 4 Q164 31 122 66 M120 70 Q48 43 0 63 Q61 66 124 80 M122 69 Q182 44 238 61 Q176 76 122 83" fill="none" stroke="#719273" strokeOpacity=".58" strokeWidth="11" strokeLinecap="round"/>
        <g fill="url(#fruitShade)"><circle cx="134" cy="89" r="10"/><circle cx="149" cy="96" r="10"/><circle cx="135" cy="108" r="10"/><circle cx="151" cy="116" r="10"/><circle cx="139" cy="128" r="10"/><circle cx="124" cy="115" r="10"/></g>
      </g>
      <g transform="translate(110 238)" opacity=".76"><path d="M0 44 Q34 1 72 27 Q91 44 113 36 Q138 20 160 44Z" fill="url(#stoneShade)"/><path d="M43 31l17-18 20 12 16-7 21 17" fill="none" stroke="#E2E9DE" strokeOpacity=".3" strokeWidth="3"/><path d="M-8 47h187" stroke="#B9C5B6" strokeOpacity=".22" strokeWidth="3"/></g>
      <g transform="translate(385 244)" opacity=".86">
        <circle cx="0" cy="0" r="9" fill="#C68B6C"/><path d="M-9 0q-1-11 9-11 10 1 9 12L4-4q-4-3-10 1z" fill="#32291F"/><path d="M-8 12q8-5 16 0l6 31H-13z" fill="#E1A741"/><path d="M-5 40l-9 26m16-26l10 26M-8 19l-18 14m26-14l15 11" fill="none" stroke="#D8B79A" strokeWidth="5" strokeLinecap="round"/><path d="M-14 66h-8m34 0h8" stroke="#D8B79A" strokeWidth="4" strokeLinecap="round"/>
      </g>
      <g fill="#E4C06C" opacity=".48"><circle cx="310" cy="180" r="3"/><circle cx="760" cy="210" r="2"/><circle cx="470" cy="94" r="2"/></g>
    </svg>
  </div>
}
