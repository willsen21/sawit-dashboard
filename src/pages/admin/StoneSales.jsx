import React, { useMemo, useState } from 'react'
import { Mountain, PackageCheck, Plus, ClipboardList, ChevronLeft, ChevronRight } from 'lucide-react'
import { useAuth } from '../../context/AuthContext'
import { useData } from '../../context/DataContext'
import { formatShortDate, todayKey } from '../../lib/dateUtils'
import { STONE_TYPES, canonicalStoneType, formatDriverName, stonePaymentMethodLabel, stonePaymentStatus } from '../../lib/stoneUtils'
import { formatKgInput } from '../../lib/kgUtils'
import { formatRupiahInput, parseRupiahInput } from '../../lib/currencyInput'

const number = (value) => Number(value || 0).toLocaleString('id-ID', { maximumFractionDigits: 2 })
const PAGE_SIZE = 21

export default function StoneSales() {
  const { currentUser } = useAuth()
  const { stoneStock, stoneSales, stoneUses, addStoneSale, addStoneUse, cloudReady, cloudError } = useData()
  const [form, setForm] = useState({ date: todayKey(), type: STONE_TYPES[0], driverName: '', netKg: '', pricePerKg: '', paymentMethod: 'transfer', paymentStatus: 'pending' })
  const [useForm, setUseForm] = useState({ date: todayKey(), type: STONE_TYPES[0], quantityKg: '', note: '' })
  const [message, setMessage] = useState('')
  const [activeTab, setActiveTab] = useState('sales')
  const [salesMonth, setSalesMonth] = useState(() => todayKey().slice(0, 7))
  const [salesPage, setSalesPage] = useState(1)
  const [usesPage, setUsesPage] = useState(1)
  const totalsFor = (type) => {
    const added = stoneStock.filter((item) => canonicalStoneType(item.type) === type).reduce((sum, item) => sum + Number(item.quantityKg || 0), 0)
    const sold = stoneSales.filter((item) => canonicalStoneType(item.type) === type).reduce((sum, item) => sum + Number(item.netKg || 0), 0)
    const used = stoneUses.filter((item) => canonicalStoneType(item.type) === type).reduce((sum, item) => sum + Number(item.quantityKg || 0), 0)
    return { added, sold, used, available: added - sold - used }
  }
  const availableFor = (type) => totalsFor(type).available
  const rows = useMemo(() => [...stoneSales].sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')) || String(b.createdAt || '').localeCompare(String(a.createdAt || ''))), [stoneSales])
  const monthRows = useMemo(() => rows.filter((sale) => sale.date?.slice(0, 7) === salesMonth), [rows, salesMonth])
  const useRows = useMemo(() => [...stoneUses].sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')) || String(b.createdAt || '').localeCompare(String(a.createdAt || ''))), [stoneUses])
  const salesPages = Math.max(1, Math.ceil(monthRows.length / PAGE_SIZE))
  const visibleSalesRows = monthRows.slice((salesPage - 1) * PAGE_SIZE, salesPage * PAGE_SIZE)
  const usesPages = Math.max(1, Math.ceil(useRows.length / PAGE_SIZE))
  const visibleUseRows = useRows.slice((usesPage - 1) * PAGE_SIZE, usesPage * PAGE_SIZE)
  const salesMonthLabel = new Date(`${salesMonth}-01T12:00:00`).toLocaleDateString('id-ID', { month: 'long', year: 'numeric' })
  const saleTotal = Math.round((Number(String(form.netKg).replaceAll('.', '').replace(',', '.')) || 0) * parseRupiahInput(form.pricePerKg))

  function shiftSalesMonth(amount) {
    const date = new Date(`${salesMonth}-01T12:00:00`)
    date.setMonth(date.getMonth() + amount)
    setSalesMonth(`${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`)
    setSalesPage(1)
  }

  function submit(event) {
    event.preventDefault()
    const result = addStoneSale({ ...form, adminId: currentUser.id })
    setMessage(result.ok ? 'Penjualan batu tersimpan.' : result.message)
    if (result.ok) setForm((current) => ({ ...current, driverName: '', netKg: '', pricePerKg: '' }))
  }

  function submitUse(event) {
    event.preventDefault()
    const result = addStoneUse({ ...useForm, adminId: currentUser.id })
    setMessage(result.ok ? 'Pemakaian batu kantor tersimpan.' : result.message)
    if (result.ok) setUseForm((current) => ({ ...current, quantityKg: '', note: '' }))
  }

  return <main className="mx-auto max-w-6xl px-4 py-6 md:px-8 md:py-10">
    <header className="mb-6"><p className="text-xs font-semibold uppercase tracking-[0.16em] text-gold-600">Pencatatan hasil</p><h1 className="mt-1 flex items-center gap-2 font-display text-2xl"><Mountain size={23} /> Catat Batu</h1><p className="mt-1 text-sm text-ink-500">Catat jenis batu, tanggal, sopir, dan berat bersih. Penjualan langsung mengurangi stok tersedia.</p></header>
    {!cloudReady && <p className="mb-4 rounded-md border border-gold-500/30 bg-gold-400/10 p-3 text-sm">Sedang memuat data bersama. Tunggu sebentar sebelum mencatat.</p>}
    {cloudError && <p role="alert" className="mb-4 rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-800">{cloudError}</p>}
    <section className="mb-6 grid grid-cols-2 gap-2 sm:grid-cols-2 lg:grid-cols-3">{STONE_TYPES.map((type) => { const total = totalsFor(type); return <article key={type} className="card overflow-hidden"><div className="h-1 bg-plantation-700"/><div className="p-3 sm:p-4"><p className="text-xs font-medium sm:text-sm">{type}</p><p className="mt-2 font-display text-lg sm:text-2xl text-plantation-800">{number(total.available)} <span className="font-sans text-sm">kg tersedia</span></p><div className="mt-3 flex flex-wrap justify-between gap-1 border-t border-ink-900/8 pt-3 text-xs text-ink-500"><span>Masuk {number(total.added)} kg</span><span>Terjual {number(total.sold)} kg</span><span>Dipakai {number(total.used)} kg</span></div></div></article> })}</section>
    <div className="mb-5 grid grid-cols-3 gap-2 rounded-xl border border-plantation-900/10 bg-paper-50 p-1" role="tablist" aria-label="Bagian catat batu">{[['sales', 'Penjualan'], ['uses', 'Pemakaian'], ['history', 'Riwayat']].map(([tab, label]) => <button key={tab} type="button" role="tab" aria-selected={activeTab === tab} onClick={() => setActiveTab(tab)} className={`rounded-lg px-2 py-2 text-sm font-semibold ${activeTab === tab ? 'bg-plantation-900 text-paper-50 shadow-sm' : 'text-ink-600 hover:bg-white'}`}>{label}</button>)}</div>
    <section className={`card mb-6 p-5 md:p-6 ${activeTab === 'sales' ? '' : 'hidden'}`}><div className="mb-5 flex items-center gap-3"><span className="flex h-10 w-10 items-center justify-center rounded-full bg-plantation-50 text-plantation-700"><PackageCheck size={19} /></span><div><h2 className="font-medium">Catat batu terjual</h2><p className="text-xs text-ink-500">Isi berat bersih yang keluar.</p></div></div>
      <form onSubmit={submit} className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        <div><label className="label" htmlFor="stone-date">Tanggal</label><input id="stone-date" className="input" type="date" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} required /></div>
        <div><label className="label" htmlFor="stone-type">Jenis batu</label><select id="stone-type" className="input" value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value, pricePerKg: e.target.value.startsWith('Batu Split') ? '425' : '' })}>{STONE_TYPES.map((type) => <option key={type}>{type}</option>)}</select><p className="mt-1 text-xs text-ink-500">Tersedia {number(availableFor(form.type))} kg</p></div>
        <div><label className="label" htmlFor="stone-driver">Nama sopir</label><input id="stone-driver" list="stone-driver-options" className="input" value={form.driverName} onChange={(e) => setForm({ ...form, driverName: e.target.value })} placeholder="Ketik atau pilih nama sopir" autoComplete="off" required /><datalist id="stone-driver-options">{[...new Set(stoneSales.map((sale) => sale.driverName).filter(Boolean))].map((name) => <option key={name} value={name} />)}</datalist></div>
        <div><label className="label" htmlFor="stone-weight">Berat bersih (kg)</label><input id="stone-weight" className="input" type="text" inputMode="decimal" value={form.netKg} onChange={(e) => setForm({ ...form, netKg: formatKgInput(e.target.value) })} placeholder="Contoh: 1.250 atau 1.250,5" required /></div>
        <div><label className="label" htmlFor="stone-price">Harga jual aktual per kg (Rp)</label><input id="stone-price" className="input" type="text" inputMode="numeric" value={form.pricePerKg} onChange={(e) => setForm({ ...form, pricePerKg: formatRupiahInput(e.target.value) })} placeholder={form.type.startsWith('Batu Split') ? 'Harga normal 425; isi 410 bila diskon' : 'Masukkan harga jual aktual'} required /><p className="mt-1 text-xs text-ink-500">Harga yang diisi menjadi dasar total penjualan. Total: Rp{saleTotal.toLocaleString('id-ID')}</p></div>
        <div><label className="label" htmlFor="stone-payment">Pembayaran</label><select id="stone-payment" className="input" value={form.paymentMethod} onChange={(e) => setForm({ ...form, paymentMethod: e.target.value, paymentStatus: e.target.value === 'transfer' ? 'pending' : form.paymentStatus })}><option value="cash">Tunai</option><option value="transfer">Transfer</option></select>{form.paymentMethod === 'transfer' ? <p className="mt-1 text-xs text-ink-500">Status: Menunggu konfirmasi owner</p> : <div className="mt-3"><label className="label" htmlFor="stone-status">Status pembayaran</label><select id="stone-status" className="input" value={form.paymentStatus} onChange={(e) => setForm({ ...form, paymentStatus: e.target.value })}><option value="paid">Lunas</option><option value="pending">Menunggu pembayaran</option></select></div>}</div>
        <div className="md:col-span-2 lg:col-span-4 rounded-lg bg-plantation-50 p-3 text-sm text-plantation-950"><div className="flex flex-wrap justify-between gap-x-4 gap-y-1"><span>Penjualan kotor</span><b>Rp{saleTotal.toLocaleString('id-ID')}</b></div></div>
        <div className="md:col-span-2 lg:col-span-4 flex flex-wrap items-center justify-between gap-3">{message && <p role="status" className={`text-sm ${message.includes('tersimpan') ? 'text-plantation-700' : 'text-red-700'}`}>{message}</p>}<button className="btn-primary ml-auto" type="submit" disabled={!cloudReady}><Plus size={16} /> Simpan penjualan</button></div>
      </form>
    </section>
    <section className={`card mb-6 p-5 md:p-6 ${activeTab === 'uses' ? '' : 'hidden'}`}><div className="mb-5 flex items-center gap-3"><span className="flex h-10 w-10 items-center justify-center rounded-full bg-gold-400/15 text-gold-700"><ClipboardList size={19} /></span><div><h2 className="font-medium">Catat pemakaian batu untuk kantor</h2><p className="text-xs text-ink-500">Pemakaian langsung mengurangi stok tersedia.</p></div></div>
      <form onSubmit={submitUse} className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        <div><label className="label" htmlFor="stone-use-date">Tanggal</label><input id="stone-use-date" className="input" type="date" value={useForm.date} onChange={(e) => setUseForm({ ...useForm, date: e.target.value })} required /></div>
        <div><label className="label" htmlFor="stone-use-type">Jenis batu</label><select id="stone-use-type" className="input" value={useForm.type} onChange={(e) => setUseForm({ ...useForm, type: e.target.value })}>{STONE_TYPES.map((type) => <option key={type}>{type}</option>)}</select><p className="mt-1 text-xs text-ink-500">Tersedia {number(availableFor(useForm.type))} kg</p></div>
        <div><label className="label" htmlFor="stone-use-quantity">Jumlah digunakan (kg)</label><input id="stone-use-quantity" className="input" type="text" inputMode="decimal" value={useForm.quantityKg} onChange={(e) => setUseForm({ ...useForm, quantityKg: formatKgInput(e.target.value) })} placeholder="Contoh: 250 atau 125,5" required /></div>
        <div><label className="label" htmlFor="stone-use-note">Catatan kebutuhan kantor</label><input id="stone-use-note" className="input" value={useForm.note} onChange={(e) => setUseForm({ ...useForm, note: e.target.value })} placeholder="Contoh: perbaikan halaman kantor" required /></div>
        <div className="md:col-span-2 lg:col-span-4 flex flex-wrap items-center justify-between gap-3">{message && <p role="status" className={`text-sm ${message.includes('tersimpan') ? 'text-plantation-700' : 'text-red-700'}`}>{message}</p>}<button className="btn-primary ml-auto" type="submit" disabled={!cloudReady}><Plus size={16} /> Simpan pemakaian</button></div>
      </form>
    </section>
    <section className={`card mb-6 overflow-hidden ${activeTab === 'history' ? '' : 'hidden'}`}><div className="border-b border-ink-900/10 px-5 py-4"><h2 className="font-medium">Riwayat pemakaian batu kantor</h2><p className="mt-1 text-xs text-ink-500">Catatan pemakaian mengurangi stok tersedia.</p></div><div className="table-scroll"><table className="compact-table w-full border-collapse"><thead><tr><th className="table-head">Tanggal</th><th className="table-head">Jenis batu</th><th className="table-head text-right">Jumlah digunakan</th><th className="table-head">Catatan</th></tr></thead><tbody>{visibleUseRows.length ? visibleUseRows.map((row) => <tr key={row.id}><td className="table-cell">{formatShortDate(row.date)}</td><td className="table-cell">{canonicalStoneType(row.type)}</td><td className="table-cell text-right font-medium">{number(row.quantityKg)} kg</td><td className="table-cell">{row.note || '—'}</td></tr>) : <tr><td colSpan="4" className="table-cell py-10 text-center text-ink-500">Belum ada pemakaian batu kantor.</td></tr>}</tbody></table></div>{useRows.length > PAGE_SIZE && <TablePagination page={usesPage} pages={usesPages} onChange={setUsesPage} />}</section>
    <section className={`card overflow-hidden ${activeTab === 'history' ? '' : 'hidden'}`}><div className="flex flex-wrap items-center justify-between gap-3 border-b border-ink-900/10 px-5 py-4"><div><h2 className="font-medium">Riwayat penjualan batu</h2><p className="mt-1 text-xs text-ink-500">Status transfer dapat dikonfirmasi owner dari halaman Stok Batu.</p></div><div className="flex items-center gap-2"><button type="button" className="btn-ghost !rounded-full !px-3 !py-2" onClick={() => shiftSalesMonth(-1)} aria-label="Bulan sebelumnya"><ChevronLeft size={17} /></button><span className="min-w-36 text-center font-medium capitalize text-plantation-950">{salesMonthLabel}</span><button type="button" className="btn-ghost !rounded-full !px-3 !py-2" onClick={() => shiftSalesMonth(1)} aria-label="Bulan berikutnya"><ChevronRight size={17} /></button></div></div><div className="table-scroll"><table className="compact-table w-full border-collapse"><thead><tr><th className="table-head">Tanggal</th><th className="table-head">Jenis batu</th><th className="table-head">Nama sopir</th><th className="table-head text-right">Berat bersih</th><th className="table-head text-right">Harga/kg</th><th className="table-head text-right">Total jual</th><th className="table-head">Pembayaran</th><th className="table-head">Status</th></tr></thead><tbody>{visibleSalesRows.length ? visibleSalesRows.map((row) => <tr key={row.id}><td className="table-cell">{formatShortDate(row.date)}</td><td className="table-cell"><span className="rounded-full bg-plantation-50 px-2.5 py-1 text-xs font-medium text-plantation-800">{canonicalStoneType(row.type)}</span></td><td className="table-cell">{formatDriverName(row.driverName)}</td><td className="table-cell text-right font-medium">{number(row.netKg)} kg</td><td className="table-cell text-right">Rp{Number(row.pricePerKg || 0).toLocaleString('id-ID')}</td><td className="table-cell text-right font-medium">Rp{Number(row.total || (Number(row.netKg || 0) * Number(row.pricePerKg || 0))).toLocaleString('id-ID')}</td><td className="table-cell">{stonePaymentMethodLabel(row)}</td><td className="table-cell">{stonePaymentStatus(row) === 'paid' ? <span className="rounded-full bg-plantation-700/10 px-2.5 py-1 text-xs font-medium text-plantation-800">Lunas</span> : <span className="rounded-full bg-gold-400/20 px-2.5 py-1 text-xs font-medium text-gold-700">{row.paymentMethod === 'transfer' ? 'Menunggu owner' : 'Menunggu pembayaran'}</span>}</td></tr>) : <tr><td colSpan="8" className="table-cell py-12 text-center text-ink-500">Belum ada penjualan batu pada bulan {salesMonthLabel}.</td></tr>}</tbody></table></div>{monthRows.length > PAGE_SIZE && <TablePagination page={salesPage} pages={salesPages} onChange={setSalesPage} />}</section>
  </main>
}

function TablePagination({ page, pages, onChange }) {
  return <nav className="pagination-bar" aria-label="Halaman tabel">
    <span className="text-xs text-ink-500">Halaman <b className="text-ink-700">{page}</b> dari {pages} · maksimal {PAGE_SIZE} baris</span>
    <div className="flex items-center gap-2">
      <button type="button" className="btn-ghost !px-3 !py-1.5 text-xs disabled:opacity-40" disabled={page <= 1} onClick={() => onChange(page - 1)}>Sebelumnya</button>
      <button type="button" className="btn-ghost !px-3 !py-1.5 text-xs disabled:opacity-40" disabled={page >= pages} onClick={() => onChange(page + 1)}>Berikutnya</button>
    </div>
  </nav>
}
