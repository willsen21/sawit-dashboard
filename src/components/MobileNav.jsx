import React, { useState } from 'react'
import { NavLink, useLocation } from 'react-router-dom'
import { KeyRound, LogOut, Menu, X } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { useData } from '../context/DataContext'
import { NAV_GROUPS, countPendingRequests, isLinkActive } from '../config/navigation'
import ChangePasswordModal from './ChangePasswordModal'
import PalmMark from './PalmMark'

export default function MobileNav({ role }) {
  const { currentUser, logout } = useAuth()
  const { cancellationRequests, cashUnlockRequests } = useData()
  const requestCount = role === 'owner' ? countPendingRequests(cancellationRequests, cashUnlockRequests) : 0
  const { pathname } = useLocation()
  const [open, setOpen] = useState(false)
  const [showPasswordModal, setShowPasswordModal] = useState(false)
  const groups = NAV_GROUPS[role]
  const activeLink = groups.flatMap((group) => group.links).find((link) => isLinkActive(link, pathname))
  const activeChild = activeLink?.children?.find((child) => child.to === pathname)
  const activeLabel = activeLink ? `${activeLink.label}${activeChild ? ` · ${activeChild.label}` : ''}` : 'Kebun Kas'
  const footerButton = 'flex min-h-12 w-full items-center gap-3 rounded-xl px-3 text-sm text-paper-100/80 transition-colors hover:bg-white/[0.07] hover:text-paper-50'

  return <>
    <header className="mobile-header lg:hidden">
      <div className="flex min-w-0 items-center gap-3"><PalmMark className="!h-9 !w-9" /><div className="min-w-0"><p className="font-display text-lg leading-tight text-paper-50">Kebun Kas</p><p className="truncate text-xs text-paper-100/80">{activeLabel}</p></div></div>
      <button type="button" className="mobile-menu-button relative" onClick={() => setOpen(true)} aria-label={requestCount ? `Buka menu, ${requestCount} permintaan menunggu` : 'Buka menu'} aria-expanded={open}><Menu size={21} />{requestCount > 0 && <span className="absolute -right-1.5 -top-1.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-gold-400 px-1 text-[11px] font-bold text-plantation-950">{requestCount}</span>}</button>
    </header>
    {open && <div className="mobile-drawer-layer lg:hidden" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setOpen(false) }}>
      <nav className="mobile-drawer" aria-label="Navigasi utama">
        <div className="flex items-center justify-between gap-3 border-b border-white/10 px-4 py-4"><div className="flex min-w-0 items-center gap-3"><span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white/10 text-sm font-semibold uppercase text-gold-300">{currentUser?.name?.slice(0, 1)}</span><div className="min-w-0"><p className="truncate font-medium text-paper-50">{currentUser?.name}</p><p className="text-xs capitalize text-paper-100/65">{role}</p></div></div><button type="button" className="mobile-menu-button" onClick={() => setOpen(false)} aria-label="Tutup menu"><X size={20} /></button></div>
        <div className="sidebar-scroll min-h-0 flex-1 overflow-y-auto p-3">
          {groups.map((group, groupIndex) => <div key={group.title || groupIndex} className={groupIndex ? 'mt-4' : ''}>
            {group.title && <p className="mb-1 px-3 text-xs font-medium text-paper-100/50">{group.title}</p>}
            <div className="space-y-1">{group.links.map((link) => {
              const { to, label, icon: Icon, end, children, showPending } = link
              const active = isLinkActive(link, pathname)
              return <React.Fragment key={to}>
                <NavLink to={to} end={end} onClick={() => setOpen(false)} className={`flex min-h-12 items-center gap-3 rounded-xl px-3 text-sm transition-colors ${active ? 'bg-paper-50 font-semibold text-plantation-950' : 'text-paper-100/80 hover:bg-white/[0.07] hover:text-paper-50'}`}><Icon size={18} className={active ? 'text-gold-600' : ''} /><span className="flex-1">{label}</span>{showPending && requestCount > 0 && <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-gold-400 px-1.5 text-[11px] font-bold text-plantation-950">{requestCount}</span>}</NavLink>
                {children && active && <div className="ml-5 space-y-0.5 border-l border-white/15 py-1 pl-3">{children.map((child) => <NavLink key={child.to} to={child.to} onClick={() => setOpen(false)} className={({ isActive }) => `flex min-h-11 items-center rounded-lg px-3 text-sm ${isActive ? 'bg-white/10 font-medium text-gold-300' : 'text-paper-100/80 hover:text-paper-50'}`}>{child.label}</NavLink>)}</div>}
              </React.Fragment>
            })}</div>
          </div>)}
        </div>
        <div className="border-t border-white/10 p-3"><button type="button" onClick={() => { setOpen(false); setShowPasswordModal(true) }} className={footerButton}><KeyRound size={18} />Ubah kata sandi</button><button type="button" onClick={logout} className={footerButton}><LogOut size={18} />Keluar</button></div>
      </nav>
    </div>}
    <ChangePasswordModal open={showPasswordModal} onClose={() => setShowPasswordModal(false)} />
  </>
}
