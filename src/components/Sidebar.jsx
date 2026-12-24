import React from 'react'
import { NavLink, useLocation } from 'react-router-dom'
import { KeyRound, LogOut, PanelLeftClose, PanelLeftOpen } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { useData } from '../context/DataContext'
import { NAV_GROUPS, countPendingRequests, isLinkActive } from '../config/navigation'
import ChangePasswordModal from './ChangePasswordModal'
import PalmMark from './PalmMark'

export default function Sidebar({ role, collapsed, onToggle }) {
  const { currentUser, logout } = useAuth()
  const { cancellationRequests, cashUnlockRequests } = useData()
  const { pathname } = useLocation()
  const [showPasswordModal, setShowPasswordModal] = React.useState(false)
  const requestCount = countPendingRequests(cancellationRequests, cashUnlockRequests)
  const toggleLabel = collapsed ? 'Buka sidebar' : 'Ciutkan sidebar'
  const footerButton = `flex min-h-10 items-center rounded-lg text-sm text-paper-100/80 transition-colors hover:bg-white/[0.07] hover:text-paper-50 ${collapsed ? 'w-full justify-center' : 'w-full gap-3 px-3'}`

  return (
    <aside className={`app-sidebar z-30 hidden text-paper-100 transition-[width] duration-200 lg:fixed lg:inset-y-0 lg:flex lg:flex-col ${collapsed ? 'lg:w-[72px]' : 'lg:w-64'}`}>
      <div className={`flex items-center gap-3 ${collapsed ? 'flex-col px-3 pb-3 pt-5' : 'px-4 pb-4 pt-5'}`}>
        <PalmMark />
        {!collapsed && <div className="min-w-0 flex-1"><p className="font-display text-xl leading-tight text-paper-50">Kebun Kas</p><p className="mt-0.5 truncate text-xs text-paper-100/65">Catatan kas sawit</p></div>}
        <button type="button" onClick={onToggle} className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-paper-100/70 transition-colors hover:bg-white/[0.07] hover:text-paper-50" title={toggleLabel} aria-label={toggleLabel}>
          {collapsed ? <PanelLeftOpen size={18} /> : <PanelLeftClose size={18} />}
        </button>
      </div>

      <nav aria-label="Navigasi utama" className={`sidebar-scroll min-h-0 flex-1 overflow-y-auto pb-4 ${collapsed ? 'px-3' : 'px-3 pt-2'}`}>
        {NAV_GROUPS[role].map((group, groupIndex) => (
          <div key={group.title || groupIndex} className={groupIndex ? (collapsed ? 'mt-3 border-t border-white/10 pt-3' : 'mt-5') : ''}>
            {group.title && !collapsed && <p className="mb-1.5 px-3 text-xs font-medium text-paper-100/50">{group.title}</p>}
            <div className="space-y-1">
              {group.links.map((link) => {
                const { to, label, icon: Icon, end, children, showPending } = link
                const active = isLinkActive(link, pathname)
                const pending = showPending ? requestCount : 0
                return <React.Fragment key={to}>
                  <NavLink
                    to={to}
                    end={end}
                    title={collapsed ? label : undefined}
                    aria-label={collapsed ? `${label}${pending ? `, ${pending} menunggu` : ''}` : undefined}
                    className={`relative flex min-h-11 items-center rounded-xl text-sm transition-colors ${collapsed ? 'justify-center' : 'gap-3 px-3'} ${active ? 'bg-paper-50 font-semibold text-plantation-950 shadow-sm' : 'text-paper-100/80 hover:bg-white/[0.07] hover:text-paper-50'}`}
                  >
                    <Icon size={18} className={active ? 'text-gold-600' : ''} />
                    {!collapsed && <span className="min-w-0 flex-1 truncate">{label}</span>}
                    {pending > 0 && <span className={`flex h-5 min-w-5 items-center justify-center rounded-full bg-gold-400 px-1.5 text-[11px] font-bold text-plantation-950 ${collapsed ? 'absolute -right-1 -top-1' : ''}`}>{pending}</span>}
                  </NavLink>
                  {children && active && !collapsed && <div className="ml-5 space-y-0.5 border-l border-white/15 py-1 pl-3">
                    {children.map((child) => <NavLink key={child.to} to={child.to} className={({ isActive }) => `flex min-h-9 items-center rounded-lg px-3 text-sm transition-colors ${isActive ? 'bg-white/10 font-medium text-gold-300' : 'text-paper-100/75 hover:bg-white/[0.07] hover:text-paper-50'}`}>{child.label}</NavLink>)}
                  </div>}
                </React.Fragment>
              })}
            </div>
          </div>
        ))}
      </nav>

      <div className="border-t border-white/10 p-3">
        <div className={`mb-1 flex items-center gap-3 ${collapsed ? 'justify-center py-1' : 'px-3 py-2'}`} title={collapsed ? currentUser?.name : undefined}>
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/10 text-sm font-semibold uppercase text-gold-300">{currentUser?.name?.slice(0, 1)}</span>
          {!collapsed && <div className="min-w-0"><p className="truncate text-sm font-medium text-paper-50">{currentUser?.name}</p><p className="text-xs capitalize text-paper-100/65">{currentUser?.role}</p></div>}
        </div>
        <button type="button" onClick={() => setShowPasswordModal(true)} className={footerButton} title="Ubah kata sandi" aria-label="Ubah kata sandi"><KeyRound size={17} />{!collapsed && 'Ubah kata sandi'}</button>
        <button type="button" onClick={logout} className={footerButton} title="Keluar" aria-label="Keluar"><LogOut size={17} />{!collapsed && 'Keluar'}</button>
      </div>
      <ChangePasswordModal open={showPasswordModal} onClose={() => setShowPasswordModal(false)} />
    </aside>
  )
}
