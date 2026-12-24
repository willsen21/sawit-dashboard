import { CalendarDays, ClipboardList, Droplets, LayoutGrid, Mountain, ReceiptText, ShieldCheck, Sprout, Users, Wallet } from 'lucide-react'
import { SHOW_FRUIT_PURCHASES } from './features'

const purchaseKind = SHOW_FRUIT_PURCHASES ? 'buah' : 'brondolan'
const purchaseChildren = (base) => [
  ...(SHOW_FRUIT_PURCHASES ? [{ to: `${base}/buah`, label: 'Buah' }] : []),
  { to: `${base}/brondolan`, label: 'Brondolan' },
]

// Satu daftar menu untuk sidebar desktop dan menu HP. Link `to` pada menu bertingkat adalah halaman awalnya.
export const NAV_GROUPS = {
  admin: [
    { links: [
      { to: '/admin', label: 'Kas Hari Ini', icon: Wallet, end: true },
      { to: '/admin/batu', label: 'Catat Batu', icon: Mountain },
      { to: `/admin/catat-pembelian/${purchaseKind}`, base: '/admin/catat-pembelian', label: 'Catat Pembelian', icon: ReceiptText, children: purchaseChildren('/admin/catat-pembelian') },
      { to: `/admin/pembelian/${purchaseKind}`, base: '/admin/pembelian', label: 'Riwayat Pembelian', icon: ClipboardList, children: purchaseChildren('/admin/pembelian') },
    ] },
  ],
  owner: [
    { title: 'Usaha', links: [
      { to: '/owner', label: 'Ringkasan', icon: LayoutGrid, end: true },
      { to: '/owner/batu', label: 'Stok Batu', icon: Mountain },
      { to: `/owner/laporan/${purchaseKind}`, base: '/owner/laporan', label: 'Laporan', icon: ClipboardList, children: [...purchaseChildren('/owner/laporan'), { to: '/owner/laporan/pinjaman', label: 'Kas Keluar' }] },
    ] },
    { title: 'Kebun', links: [
      { to: '/owner/operasional', label: 'Operasional Kebun', icon: CalendarDays },
      { to: '/owner/kebun-pribadi', label: 'Kebun', icon: Sprout },
      { to: '/owner/getah', label: 'Sawit Pal 6', icon: Droplets },
    ] },
    { title: 'Pengawasan', links: [
      { to: '/owner/kontrol-transaksi', label: 'Kontrol Transaksi', icon: ShieldCheck, showPending: true },
      { to: '/owner/admin', label: 'Kelola Admin', icon: Users },
    ] },
  ],
}

export function isLinkActive({ to, base, end }, pathname) {
  if (end) return pathname === to
  const root = base || to
  return pathname === root || pathname.startsWith(`${root}/`)
}

export function countPendingRequests(cancellationRequests = [], cashUnlockRequests = []) {
  return [...cancellationRequests, ...cashUnlockRequests].filter((item) => item.status === 'pending').length
}
