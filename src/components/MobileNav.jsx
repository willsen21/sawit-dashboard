import React, { useState } from 'react'
import { NavLink, useLocation } from 'react-router-dom'
import { LayoutGrid, ClipboardList, Users, Wallet, ReceiptText, ShieldCheck, LogOut, CalendarDays, Sprout, Menu, X, Mountain, KeyRound, Droplets } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { SHOW_FRUIT_PURCHASES } from '../config/features'
import ChangePasswordModal from './ChangePasswordModal'
import { useData } from '../context/DataContext'

const defaultPurchaseKind = SHOW_FRUIT_PURCHASES ? 'buah' : 'brondolan'
const ADMIN_LINKS = [
  { to: '/admin', label: 'Kas Hari Ini', icon: Wallet, end: true },
  { to: '/admin/batu', label: 'Catat Batu', icon: Mountain },
  { to: `/admin/catat-pembelian/${defaultPurchaseKind}`, label: 'Catat Pembelian', icon: ReceiptText, children: [...(SHOW_FRUIT_PURCHASES ? [{ to: '/admin/catat-pembelian/buah', label: 'Buah' }] : []), { to: '/admin/catat-pembelian/brondolan', label: 'Brondolan' }] },
  { to: `/admin/pembelian/${defaultPurchaseKind}`, label: 'Riwayat Pembelian', icon: ClipboardList, children: [...(SHOW_FRUIT_PURCHASES ? [{ to: '/admin/pembelian/buah', label: 'Buah' }] : []), { to: '/admin/pembelian/brondolan', label: 'Brondolan' }] },
]

const OWNER_LINKS = [
  { to: '/owner', label: 'Ringkasan', icon: LayoutGrid, end: true },
  { to: '/owner/batu', label: 'Stok Batu', icon: Mountain },
  { to: `/owner/laporan/${defaultPurchaseKind}`, label: 'Laporan', icon: ClipboardList, children: [...(SHOW_FRUIT_PURCHASES ? [{ to: '/owner/laporan/buah', label: 'Buah' }] : []), { to: '/owner/laporan/brondolan', label: 'Brondolan' }, { to: '/owner/laporan/pinjaman', label: 'Kas Keluar' }] },
  { to: '/owner/operasional', label: 'Operasional Kebun', icon: CalendarDays },
  { to: '/owner/kebun-pribadi', label: 'Kebun', icon: Sprout },
  { to: '/owner/getah', label: 'Sawit Pal 6', icon: Droplets },
  { to: '/owner/kontrol-transaksi', label: 'Kontrol Transaksi', icon: ShieldCheck },
  { to: '/owner/admin', label: 'Kelola Admin', icon: Users },
]

export default function MobileNav({ role }) {
  const { currentUser, logout } = useAuth()
  const { cancellationRequests = [], cashUnlockRequests = [] } = useData()
  const requestCount = cancellationRequests.filter((item) => item.status === 'pending').length + cashUnlockRequests.filter((item) => item.status === 'pending').length
  const location = useLocation()
  const [open, setOpen] = useState(false)
  const [showPasswordModal, setShowPasswordModal] = useState(false)
  const links = role === 'owner' ? OWNER_LINKS : ADMIN_LINKS
  const activeLink = links.find(({ to, end, children }) => children?.some((child) => child.to === location.pathname) || (end ? location.pathname === to : location.pathname.startsWith(to)))
  const activeChild = activeLink?.children?.find((child) => child.to === location.pathname)
  const activeLabel = activeLink ? `${activeLink.label}${activeChild ? ` · ${activeChild.label}` : ''}` : 'Kebun Kas'

  return <>
    <header className="mobile-header lg:hidden">
      <div className="min-w-0"><p className="font-display text-lg leading-tight text-paper-50">Kebun Kas</p><p className="truncate text-xs text-paper-100/80">{activeLabel}</p></div>
      <button type="button" className="mobile-menu-button" onClick={() => setOpen(true)} aria-label="Buka menu" aria-expanded={open}><Menu size={21} /></button>
    </header>
    {open && <div className="mobile-drawer-layer lg:hidden" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setOpen(false) }}>
      <nav className="mobile-drawer" aria-label="Navigasi utama">
        <div className="flex items-center justify-between border-b border-paper-50/10 px-5 py-4"><div><p className="font-display text-lg text-paper-50">Kebun Kas</p><p className="mt-1 text-xs capitalize text-paper-100/60">{currentUser?.name} · {role}</p></div><button type="button" className="mobile-menu-button" onClick={() => setOpen(false)} aria-label="Tutup menu"><X size={20} /></button></div>
        <div className="min-h-0 flex-1 space-y-1 overflow-y-auto p-3">{links.map(({ to, label, icon: Icon, end, children }) => { const nestedActive = children?.some((child) => child.to === location.pathname); return <React.Fragment key={to}><NavLink to={to} end={end} onClick={() => setOpen(false)} className={({ isActive }) => `flex min-h-12 items-center gap-3 rounded-lg px-3 text-sm transition-colors ${isActive || nestedActive ? 'bg-gold-500/15 font-medium text-gold-300' : 'text-paper-100/75 hover:bg-paper-50/5 hover:text-paper-50'}`}><Icon size={18} />{label}{role === 'owner' && to === '/owner/kontrol-transaksi' && requestCount > 0 && <span className="ml-auto rounded-full bg-gold-400 px-2 py-0.5 text-[11px] font-semibold text-plantation-950">{requestCount}</span>}</NavLink>{nestedActive && <div className="ml-8 space-y-1 border-l border-paper-50/15 pl-3">{children.map((child) => <NavLink key={child.to} to={child.to} onClick={() => setOpen(false)} className={({ isActive }) => `block rounded-lg px-3 py-2.5 text-sm ${isActive ? 'font-medium text-gold-300' : 'text-paper-100/80 hover:text-paper-50'}`}>{child.label}</NavLink>)}</div>}</React.Fragment> })}</div>
        <div className="mt-auto border-t border-paper-50/10 p-3"><button type="button" onClick={() => { setOpen(false); setShowPasswordModal(true) }} className="mb-1 flex min-h-12 w-full items-center gap-3 rounded-lg px-3 text-sm text-paper-100/75 transition-colors hover:bg-paper-50/5 hover:text-paper-50"><KeyRound size={18} />Ubah kata sandi</button><button type="button" onClick={logout} className="flex min-h-12 w-full items-center gap-3 rounded-lg px-3 text-sm text-paper-100/75 transition-colors hover:bg-paper-50/5 hover:text-paper-50"><LogOut size={18} />Keluar</button></div>
      </nav>
    </div>}
    <ChangePasswordModal open={showPasswordModal} onClose={() => setShowPasswordModal(false)} />
  </>
}
