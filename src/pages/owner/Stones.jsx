import React, { useMemo, useState } from 'react'
import { CheckCircle2, Mountain, PackagePlus, Scale, Pencil, Trash2, ChevronLeft, ChevronRight } from 'lucide-react'
import { useAuth } from '../../context/AuthContext'
import { useData } from '../../context/DataContext'
import { formatShortDate, todayKey } from '../../lib/dateUtils'
import { STONE_TYPES, canonicalStoneType, formatDriverName, stonePaymentMethodLabel, stonePaymentStatus } from '../../lib/stoneUtils'
import { formatKgInput } from '../../lib/kgUtils'
import { formatRupiahInput } from '../../lib/currencyInput'
import { calculateStoneSaleBatchCosts, getStoneSaleEconomics, STONE_EXTRA_TRUCK_COST } from '../../lib/stoneCalculations'
import Modal from '../../components/Modal'

const number = (value) => Number(value || 0).toLocaleString('id-ID', { maximumFractionDigits: 2 })
const PAGE_SIZE = 21
export default function Stones() {
  const { currentUser } = useAuth()
  const { stoneStock, stoneSales, stoneUses, addStoneStock, updateStoneStock, deleteStoneStock, updateStoneSale, deleteStoneSale, markStoneSalePaid, cloudReady, cloudError } = useData()
  const [form, setForm] = useState({ date: todayKey(), type: STONE_TYPES[0], quantityKg: '', truckCount: '1', extraTruckCost: false, supplierPaymentStatus: 'pending', note: '' })
  const [message, setMessage] = useState('')
  const [activeTab, setActiveTab] = useState('stock')
  const [saleToConfirm, setSaleToConfirm] = useState(null)
  const [stockToDelete, setStockToDelete] = useState(null)
  const [stockToEdit, setStockToEdit] = useState(null)
  const [editForm, setEditForm] = useState({ date: '', type: STONE_TYPES[0], quantityKg: '', truckCount: '1', extraTruckCost: false, supplierPaymentStatus: 'pending', costDetailsEntered: false, note: '' })
  const [editError, setEditError] = useState('')
  const [saleToEdit, setSaleToEdit] = useState(null)
  const [saleToDelete, setSaleToDelete] = useState(null)
  const [salesMonth, setSalesMonth] = useState(() => todayKey().slice(0, 7))
  const [stockPage, setStockPage] = useState(1)
  const [salesPage, setSalesPage] = useState(1)
  const [saleEditForm, setSaleEditForm] = useState({ date: '', type: STONE_TYPES[0], driverName: '', netKg: '', pricePerKg: '', paymentMethod: 'transfer', paymentStatus: 'pending', note: '' })
  const [saleEditError, setSaleEditError] = useState('')
  const totals = (type) => {
    const added = stoneStock.filter((item) => canonicalStoneType(item.type) === type).reduce((sum, item) => sum + Number(item.quantityKg || 0), 0)
    const sold = stoneSales.filter((item) => canonicalStoneType(item.type) === type).reduce((sum, item) => sum + Number(item.netKg || 0), 0)
    const used = stoneUses.filter((item) => canonicalStoneType(item.type) === type).reduce((sum, item) => sum + Number(item.quantityKg || 0), 0)
    return { added, sold, used, available: added - sold - used }
  }
  const rows = useMemo(() => [...stoneSales].sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')) || String(b.createdAt || '').localeCompare(String(a.createdAt || ''))), [stoneSales])
  const stockRows = useMemo(() => [...stoneStock].sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')) || String(b.createdAt || '').localeCompare(String(a.createdAt || ''))), [stoneStock])
  const monthSales = useMemo(() => rows.filter((sale) => sale.date?.slice(0, 7) === salesMonth), [rows, salesMonth])
  const stockPageCount = Math.max(1, Math.ceil(stockRows.length / PAGE_SIZE))
  const visibleStockRows = stockRows.slice((stockPage - 1) * PAGE_SIZE, stockPage * PAGE_SIZE)
  const salesPageCount = Math.max(1, Math.ceil(monthSales.length / PAGE_SIZE))
  const visibleSalesRows = monthSales.slice((salesPage - 1) * PAGE_SIZE, salesPage * PAGE_SIZE)
  const batchSaleCosts = useMemo(() => calculateStoneSaleBatchCosts(stoneStock, stoneSales, stoneUses), [stoneStock, stoneSales, stoneUses])
  const stoneProfitSummary = useMemo(() => monthSales.reduce((summary, sale) => {
    const canonicalType = canonicalStoneType(sale.type)
    const group = canonicalType === STONE_TYPES[0] ? summary.besscoss : canonicalType.startsWith('Batu Split') ? summary.split : null
    if (!group) return summary
    const netKg = Number(sale.netKg || 0)
    group.netKg += netKg
    const economics = getStoneSaleEconomics(sale, batchSaleCosts.get(sale.id))
    group.revenue += economics.grossSale
    group.profit += economics.profit || 0
    group.capital += economics.capitalCost || 0
    group.legacyCount += economics.legacy ? 1 : 0
    return summary
  }, {
    besscoss: { netKg: 0, revenue: 0, capital: 0, profit: 0, legacyCount: 0 },
    split: { netKg: 0, revenue: 0, capital: 0, profit: 0, legacyCount: 0 },
  }), [monthSales, batchSaleCosts])

  function shiftSalesMonth(amount) {
    const date = new Date(`${salesMonth}-01T12:00:00`)
    date.setMonth(date.getMonth() + amount)
    setSalesMonth(`${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`)
    setSalesPage(1)
  }

  const salesMonthLabel = new Date(`${salesMonth}-01T12:00:00`).toLocaleDateString('id-ID', { month: 'long', year: 'numeric' })

  function submit(event) {
    event.preventDefault()
    const result = addStoneStock({ ...form, ownerId: currentUser.id })
    setMessage(result.ok ? 'Stok batu berhasil ditambahkan.' : result.message)
    if (result.ok) setForm((current) => ({ ...current, quantityKg: '', note: '' }))
  }

  function confirmPaid() {
    if (!saleToConfirm) return
    const result = markStoneSalePaid(saleToConfirm.id, currentUser.id)
    setMessage(result.ok ? 'Status penjualan berhasil diperbarui menjadi lunas.' : result.message)
    setSaleToConfirm(null)
  }

  function openStockEdit(row) {
    setStockToEdit(row)
    setEditForm({ date: row.date, type: canonicalStoneType(row.type), quantityKg: number(row.quantityKg), truckCount: String(row.truckCount || 1), extraTruckCost: Boolean(row.extraTruckCost), supplierPaymentStatus: row.supplierPaymentStatus || '', costDetailsEntered: Boolean(row.costDetailsEntered), note: row.note || '' })
    setEditError('')
  }

  function saveStockEdit(event) {
    event.preventDefault()
    const result = updateStoneStock(stockToEdit.id, editForm, currentUser.id)
    if (!result.ok) return setEditError(result.message)
    setStockToEdit(null)
    setMessage('Catatan stok berhasil diperbarui.')
  }

  function confirmDeleteStock() {
    if (!stockToDelete) return
    const result = deleteStoneStock(stockToDelete.id, currentUser.id)
    if (!result.ok) setMessage(result.message)
    else setMessage('Catatan stok batu berhasil dihapus.')
    setStockToDelete(null)
  }

  function openSaleEdit(row) {
    setSaleToEdit(row)
    setSaleEditForm({ date: row.date, type: canonicalStoneType(row.type), driverName: row.driverName || '', netKg: number(row.netKg), pricePerKg: formatRupiahInput(row.pricePerKg || 0), paymentMethod: row.paymentMethod === 'paid' ? 'cash' : row.paymentMethod || 'transfer', paymentStatus: stonePaymentStatus(row), note: row.note || '' })
    setSaleEditError('')
  }

  function saveSaleEdit(event) {
    event.preventDefault()
    const result = updateStoneSale(saleToEdit.id, saleEditForm, currentUser.id)
    if (!result.ok) return setSaleEditError(result.message)
    setSaleToEdit(null)
    setMessage('Catatan penjualan berhasil diperbarui.')
  }

  function confirmDeleteSale() {
    if (!saleToDelete) return
    const result = deleteStoneSale(saleToDelete.id, currentUser.id)
    setMessage(result.ok ? 'Catatan penjualan batu berhasil dihapus.' : result.message)
    setSaleToDelete(null)
  }

  return <main className="mx-auto max-w-none px-4 py-6 md:px-8 md:py-10">
    <header className="mb-6"><p className="text-xs font-semibold uppercase tracking-[0.16em] text-gold-600">Persediaan</p><h1 className="mt-1 flex items-center gap-2 font-display text-2xl"><Mountain size={23} /> Stok Batu</h1><p className="mt-1 text-sm text-ink-500">Kelola stok masuk, pemakaian, dan penjualan. Setiap batu yang keluar langsung mengurangi stok tersedia.</p></header><datalist id="stone-driver-options">{[...new Set(stoneSales.map((sale) => sale.driverName).filter(Boolean))].map((name) => <option key={name} value={name} />)}</datalist>
    {!cloudReady && <p className="mb-4 rounded-md border border-gold-500/30 bg-gold-400/10 p-3 text-sm">Sedang memuat data bersama. Tunggu sebentar sebelum mengubah stok.</p>}
    {cloudError && <p role="alert" className="mb-4 rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-800">{cloudError}</p>}
    <section className="mb-6 grid grid-cols-2 gap-2 sm:grid-cols-2 lg:grid-cols-3">{STONE_TYPES.map((type) => { const total = totals(type); return <article key={type} className="card overflow-hidden"><div className="h-1 bg-plantation-700"/><div className="p-3 sm:p-4"><p className="text-xs font-medium sm:text-sm">{type}</p><p className="mt-2 font-display text-lg sm:text-2xl text-plantation-800">{number(total.available)} <span className="font-sans text-sm">kg tersedia</span></p><div className="mt-3 flex flex-wrap justify-between gap-1 border-t border-ink-900/8 pt-3 text-xs text-ink-500"><span>Masuk {number(total.added)} kg</span><span>Terjual {number(total.sold)} kg</span><span>Dipakai {number(total.used)} kg</span></div></div></article> })}</section>
    <div className="mb-5 grid grid-cols-3 gap-2 rounded-xl border border-plantation-900/10 bg-paper-50 p-1" role="tablist" aria-label="Bagian stok batu">{[['stock', 'Stok Masuk'], ['uses', 'Pemakaian'], ['sales', 'Penjualan']].map(([tab, label]) => <button key={tab} type="button" role="tab" aria-selected={activeTab === tab} onClick={() => setActiveTab(tab)} className={`rounded-lg px-2 py-2 text-sm font-semibold ${activeTab === tab ? 'bg-plantation-900 text-paper-50 shadow-sm' : 'text-ink-600 hover:bg-white'}`}>{label}</button>)}</div>
    <section className={`card mb-6 p-5 md:p-6 ${activeTab === 'stock' ? '' : 'hidden'}`}><div className="mb-5 flex items-center gap-3"><span className="flex h-10 w-10 items-center justify-center rounded-full bg-gold-400/15 text-gold-700"><PackagePlus size={19} /></span><div><h2 className="font-medium">Tambah stok batu</h2><p className="text-xs text-ink-500">Tanggal, jumlah mobil, dan tanda biaya PP tersimpan pada batch stok ini.</p></div></div><form onSubmit={submit} className="grid gap-4 md:grid-cols-2 lg:grid-cols-4"><div><label className="label" htmlFor="stock-date">Tanggal stok masuk</label><input id="stock-date" className="input" type="date" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} required /></div><div><label className="label" htmlFor="stock-type">Jenis batu</label><select id="stock-type" className="input" value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value })}>{STONE_TYPES.map((type) => <option key={type}>{type}</option>)}</select></div><div><label className="label" htmlFor="stock-quantity">Jumlah masuk (kg)</label><input id="stock-quantity" className="input" type="text" inputMode="decimal" value={form.quantityKg} onChange={(e) => setForm({ ...form, quantityKg: formatKgInput(e.target.value) })} placeholder="Contoh: 1.500 atau 1.250,5" required /></div><div><label className="label" htmlFor="stock-trucks">Jumlah mobil</label><input id="stock-trucks" className="input" type="number" min="1" step="1" value={form.truckCount} onChange={(e) => setForm({ ...form, truckCount: e.target.value })} required /></div><div><label className="label" htmlFor="stock-supplier-payment">Status bayar pemasok</label><select id="stock-supplier-payment" className="input" value={form.supplierPaymentStatus} onChange={(e) => setForm({ ...form, supplierPaymentStatus: e.target.value })}><option value="pending">Belum dibayar</option><option value="paid">Sudah dibayar</option></select></div><label className="flex items-start gap-2 rounded-lg border border-ink-900/10 bg-paper-50 p-3 text-sm"><input className="mt-1" type="checkbox" checked={form.extraTruckCost} onChange={(e) => setForm({ ...form, extraTruckCost: e.target.checked })} /><span>Batch ini memakai tambahan PP <b>Rp{STONE_EXTRA_TRUCK_COST.toLocaleString('id-ID')}/mobil</b></span></label><div><label className="label" htmlFor="stock-note">Catatan (opsional)</label><input id="stock-note" className="input" value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} placeholder="Asal atau keterangan stok" /></div><div className="md:col-span-2 lg:col-span-4 rounded-lg bg-plantation-50 p-3 text-sm text-plantation-950"><p className="text-xs text-plantation-700">Jika PP dicentang, kg dari batch ini menambah modal penjualan Rp15/kg. Rp500.000/mobil tetap tercatat sebagai biaya batch pada tanggal stok masuk.</p></div><div className="md:col-span-2 lg:col-span-4 flex flex-wrap items-center justify-between gap-3">{message && <p role="status" className={`text-sm ${message.includes('berhasil') ? 'text-plantation-700' : 'text-red-700'}`}>{message}</p>}<button className="btn-primary ml-auto" type="submit" disabled={!cloudReady}><PackagePlus size={16} /> Tambahkan stok</button></div></form></section>
    <section className={`card mb-6 overflow-hidden ${activeTab === 'stock' ? '' : 'hidden'}`}>
      <div className="flex items-center gap-2 border-b border-ink-900/10 px-5 py-4"><Scale size={17} className="text-plantation-700"/><div><h2 className="font-medium">Riwayat stok masuk</h2><p className="mt-1 text-xs text-ink-500">Daftar penambahan persediaan per jenis batu.</p></div></div>
      <div className="table-scroll"><table className="compact-table w-full min-w-[850px] border-collapse"><thead><tr><th className="table-head">Tanggal stok masuk</th><th className="table-head">Jenis batu</th><th className="table-head text-right">Stok masuk</th><th className="table-head text-right">Mobil</th><th className="table-head">Biaya PP Rp500.000</th><th className="table-head">Bayar pemasok</th><th className="table-head">Catatan</th><th className="table-head">Aksi</th></tr></thead><tbody>{stockRows.length ? visibleStockRows.map((row) => <tr key={row.id}><td className="table-cell">{formatShortDate(row.date)}</td><td className="table-cell">{canonicalStoneType(row.type)}</td><td className="table-cell text-right font-medium">{number(row.quantityKg)} kg</td><td className="table-cell text-right">{row.truckCount || '—'}</td><td className="table-cell">{row.extraTruckCost ? 'Ya' : 'Tidak'}</td><td className="table-cell">{row.supplierPaymentStatus === 'paid' ? 'Sudah dibayar' : row.supplierPaymentStatus === 'pending' ? 'Belum dibayar' : 'Tidak dicatat'}</td><td className="table-cell">{row.note || '—'}</td><td className="table-cell"><div className="flex gap-1"><button type="button" className="btn-ghost !px-2 !py-1.5" disabled={!cloudReady} onClick={() => openStockEdit(row)} title="Edit stok"><Pencil size={15} /></button><button type="button" className="rounded-md p-2 text-red-700 hover:bg-red-50 disabled:opacity-40" disabled={!cloudReady} onClick={() => setStockToDelete(row)} title="Hapus stok"><Trash2 size={15} /></button></div></td></tr>) : <tr><td colSpan="8" className="table-cell py-10 text-center text-ink-500">Belum ada stok batu yang dicatat.</td></tr>}</tbody></table></div>
      {stockRows.length > PAGE_SIZE && <TablePagination page={stockPage} pages={stockPageCount} onChange={setStockPage} />}
    </section>
    <section className={`card mb-6 overflow-hidden ${activeTab === 'uses' ? '' : 'hidden'}`}><div className="border-b border-ink-900/10 px-5 py-4"><h2 className="font-medium">Pemakaian batu untuk kantor</h2><p className="mt-1 text-xs text-ink-500">Riwayat pemakaian yang dicatat admin dan pengurangannya dari persediaan.</p></div><div className="table-scroll"><table className="compact-table w-full border-collapse"><thead><tr><th className="table-head">Tanggal</th><th className="table-head">Jenis batu</th><th className="table-head text-right">Jumlah digunakan</th><th className="table-head">Catatan</th></tr></thead><tbody>{stoneUses.length ? [...stoneUses].sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')) || String(b.createdAt || '').localeCompare(String(a.createdAt || ''))).map((row) => <tr key={row.id}><td className="table-cell">{formatShortDate(row.date)}</td><td className="table-cell">{canonicalStoneType(row.type)}</td><td className="table-cell text-right font-medium">{number(row.quantityKg)} kg</td><td className="table-cell">{row.note || '—'}</td></tr>) : <tr><td colSpan="4" className="table-cell py-10 text-center text-ink-500">Belum ada pemakaian batu kantor.</td></tr>}</tbody></table></div></section>
    <section className={`card overflow-hidden ${activeTab === 'sales' ? '' : 'hidden'}`}>
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-ink-900/10 px-5 py-4"><div><h2 className="font-medium">Batu yang terjual</h2><p className="mt-1 text-xs text-ink-500">Split: modal normal Rp304,5/kg; stok PP Rp319,5/kg. Untung = (harga jual aktual − modal) × kg.</p><p className="mt-1 text-xs text-ink-500">Besscoss: untung dasar Rp110/kg; kg dari stok PP menjadi Rp95/kg. Modal total tersedia di kartu ringkasan.</p><p className="mt-1 text-xs text-ink-500">{stoneProfitSummary.besscoss.legacyCount + stoneProfitSummary.split.legacyCount ? `${stoneProfitSummary.besscoss.legacyCount + stoneProfitSummary.split.legacyCount} penjualan memiliki batch PP yang belum ditandai lengkap; angka untungnya memakai asumsi tanpa PP.` : 'Penjualan bulan ini memiliki penanda batch PP yang lengkap.'}</p></div><div className="flex items-center gap-2"><button type="button" className="btn-ghost !rounded-full !px-3 !py-2" onClick={() => shiftSalesMonth(-1)} aria-label="Bulan sebelumnya"><ChevronLeft size={17} /><span className="hidden sm:inline">Bulan sebelumnya</span></button><span className="min-w-36 text-center font-medium capitalize text-plantation-950">{salesMonthLabel}</span><button type="button" className="btn-ghost !rounded-full !px-3 !py-2" onClick={() => shiftSalesMonth(1)} aria-label="Bulan berikutnya"><span className="hidden sm:inline">Bulan berikutnya</span><ChevronRight size={17} /></button></div></div>
      <div className="grid gap-3 border-b border-ink-900/10 bg-paper-50/50 p-4 sm:grid-cols-2 xl:grid-cols-4">
        <StoneMetric label="Besscoss · berat terjual" value={`${number(stoneProfitSummary.besscoss.netKg)} kg`} />
        <StoneMetric label="Besscoss · penjualan kotor" value={`Rp${stoneProfitSummary.besscoss.revenue.toLocaleString('id-ID')}`} />
        <StoneMetric label="Besscoss · modal total" value={`Rp${stoneProfitSummary.besscoss.capital.toLocaleString('id-ID')}`} />
        <StoneMetric label="Besscoss · keuntungan aktual" value={`Rp${stoneProfitSummary.besscoss.profit.toLocaleString('id-ID')}`} highlight />
        <StoneMetric label="Batu Split · berat terjual" value={`${number(stoneProfitSummary.split.netKg)} kg`} />
        <StoneMetric label="Batu Split · penjualan kotor" value={`Rp${stoneProfitSummary.split.revenue.toLocaleString('id-ID')}`} />
        <StoneMetric label="Batu Split · modal total" value={`Rp${stoneProfitSummary.split.capital.toLocaleString('id-ID')}`} />
        <StoneMetric label="Batu Split · keuntungan aktual" value={`Rp${stoneProfitSummary.split.profit.toLocaleString('id-ID')}`} highlight />
      </div>
      <div className="table-scroll"><table className="compact-table w-full min-w-[1080px] table-fixed border-collapse text-xs"><thead><tr><th className="table-head">Tanggal</th><th className="table-head">Jenis batu</th><th className="table-head">Nama sopir</th><th className="table-head text-right">Berat bersih</th><th className="table-head">Stok PP terpakai</th><th className="table-head text-right">Harga/kg</th><th className="table-head text-right">Total jual</th><th className="table-head">Pembayaran</th><th className="table-head">Status</th><th className="table-head text-right">Keuntungan</th><th className="table-head">Catatan owner</th><th className="table-head">Aksi</th></tr></thead><tbody>{visibleSalesRows.length ? visibleSalesRows.map((row) => {
        const isPaid = stonePaymentStatus(row) === 'paid'
        const isTransfer = row.paymentMethod === 'transfer'
        const batchCost = batchSaleCosts.get(row.id)
        const economics = getStoneSaleEconomics(row, batchCost)
        const rowRevenue = economics.grossSale
        const rowProfit = economics.profit
        return <tr key={row.id}>
          <td className="table-cell">{formatShortDate(row.date)}</td>
          <td className="table-cell">{canonicalStoneType(row.type)}</td>
          <td className="table-cell">{formatDriverName(row.driverName)}</td>
          <td className="table-cell text-right font-medium">{number(row.netKg)} kg</td>
          <td className="table-cell">{row.extraTruckCost ? <span className="text-plantation-800">PP tercatat</span> : batchCost?.ppAffectedKg > 0 ? batchCost.ppAllocations.map((allocation, index) => <span key={`${allocation.date}-${index}`} className="block text-xs text-plantation-800">Stok {formatShortDate(allocation.date)} · {number(allocation.quantityKg)} kg</span>) : batchCost?.ppKnown ? 'Tidak' : 'Belum diketahui'}{batchCost?.ppAffectedKg > 0 && batchCost.ppAffectedKg < Number(row.netKg || 0) ? <small className="block text-[10px] text-ink-500">Hanya sebagian muatan memakai stok PP</small> : null}</td>
          <td className="table-cell text-right">Rp{Number(row.pricePerKg || 0).toLocaleString('id-ID')}</td>
          <td className="table-cell text-right font-medium">Rp{rowRevenue.toLocaleString('id-ID')}</td>
          <td className="table-cell">{stonePaymentMethodLabel(row)}</td>
          <td className="table-cell">{isPaid ? <span className="rounded-full bg-plantation-700/10 px-2.5 py-1 text-xs font-medium text-plantation-800">Lunas</span> : <span className="rounded-full bg-gold-400/20 px-2.5 py-1 text-xs font-medium text-gold-700">{isTransfer ? 'Menunggu owner' : 'Menunggu pembayaran'}</span>}</td>
          <td className={`table-cell text-right font-medium ${rowProfit < 0 ? 'text-red-700' : 'text-plantation-800'}`}>{rowProfit === null ? '—' : `Rp${rowProfit.toLocaleString('id-ID')}`}</td>
          <td className="table-cell max-w-xs whitespace-pre-wrap">{row.note || '—'}</td>
          <td className="table-cell"><div className="flex flex-wrap items-center gap-1">{isTransfer && !isPaid && <button type="button" className="btn-ghost !px-2 !py-1.5 text-xs" disabled={!cloudReady} onClick={() => setSaleToConfirm(row)}><CheckCircle2 size={14} /> Lunas</button>}{isPaid && <span className="px-1 text-xs text-ink-500">Selesai</span>}<button type="button" className="btn-ghost !px-2 !py-1.5" disabled={!cloudReady} onClick={() => openSaleEdit(row)} title="Edit penjualan"><Pencil size={15} /></button><button type="button" className="rounded-md p-2 text-red-700 hover:bg-red-50 disabled:opacity-40" disabled={!cloudReady} onClick={() => setSaleToDelete(row)} title="Hapus penjualan"><Trash2 size={15} /></button></div></td>
        </tr>
      }) : <tr><td colSpan="12" className="table-cell py-12 text-center text-ink-500">Belum ada penjualan batu pada bulan {salesMonthLabel}.</td></tr>}</tbody></table></div>
      {monthSales.length > PAGE_SIZE && <TablePagination page={salesPage} pages={salesPageCount} onChange={setSalesPage} />}
    </section>
    <Modal open={Boolean(saleToConfirm)} onClose={() => setSaleToConfirm(null)} title="Konfirmasi pelunasan">
      {saleToConfirm && <div className="space-y-4"><p className="text-sm text-ink-700">Pastikan transfer untuk catatan berikut sudah diterima sebelum menandai lunas.</p><div className="rounded-lg bg-plantation-50 p-4 text-sm"><p><b>{canonicalStoneType(saleToConfirm.type)}</b> · {formatDriverName(saleToConfirm.driverName)}</p><p className="mt-1">{formatShortDate(saleToConfirm.date)} · {number(saleToConfirm.netKg)} kg</p></div><div className="flex justify-end gap-2"><button type="button" className="btn-ghost" onClick={() => setSaleToConfirm(null)}>Batal</button><button type="button" className="btn-primary" onClick={confirmPaid}><CheckCircle2 size={16} /> Ya, tandai lunas</button></div></div>}
    </Modal>
    <Modal open={Boolean(stockToEdit)} onClose={() => setStockToEdit(null)} title="Edit catatan stok batu">
      <form onSubmit={saveStockEdit} className="space-y-4">
        <div><label className="label" htmlFor="edit-stock-date">Tanggal stok</label><input id="edit-stock-date" className="input" type="date" value={editForm.date} onChange={(e) => setEditForm({ ...editForm, date: e.target.value })} required /></div>
        <div><label className="label" htmlFor="edit-stock-type">Jenis batu</label><select id="edit-stock-type" className="input" value={editForm.type} onChange={(e) => setEditForm({ ...editForm, type: e.target.value })}>{STONE_TYPES.map((type) => <option key={type}>{type}</option>)}</select></div>
        <div><label className="label" htmlFor="edit-stock-quantity">Jumlah masuk (kg)</label><input id="edit-stock-quantity" className="input" inputMode="decimal" value={editForm.quantityKg} onChange={(e) => setEditForm({ ...editForm, quantityKg: formatKgInput(e.target.value) })} required /></div>
        <label className="flex items-start gap-2 rounded-lg border border-ink-900/10 bg-paper-50 p-3 text-sm"><input className="mt-1" type="checkbox" checked={editForm.costDetailsEntered} onChange={(e) => setEditForm({ ...editForm, costDetailsEntered: e.target.checked })} /><span>Catat rincian modal untuk batch ini</span></label>
        {editForm.costDetailsEntered && <><div><label className="label" htmlFor="edit-stock-trucks">Jumlah mobil</label><input id="edit-stock-trucks" className="input" type="number" min="1" step="1" value={editForm.truckCount} onChange={(e) => setEditForm({ ...editForm, truckCount: e.target.value })} required /></div><label className="flex items-start gap-2 rounded-lg border border-ink-900/10 bg-paper-50 p-3 text-sm"><input className="mt-1" type="checkbox" checked={editForm.extraTruckCost} onChange={(e) => setEditForm({ ...editForm, extraTruckCost: e.target.checked })} /><span>Batch ini memakai tambahan PP Rp500.000/mobil</span></label></>}
        <div><label className="label" htmlFor="edit-stock-payment">Status bayar pemasok</label><select id="edit-stock-payment" className="input" value={editForm.supplierPaymentStatus} onChange={(e) => setEditForm({ ...editForm, supplierPaymentStatus: e.target.value })}><option value="">Tidak dicatat</option><option value="pending">Belum dibayar</option><option value="paid">Sudah dibayar</option></select></div><div><label className="label" htmlFor="edit-stock-note">Catatan</label><input id="edit-stock-note" className="input" value={editForm.note} onChange={(e) => setEditForm({ ...editForm, note: e.target.value })} /></div>
        {editError && <p role="alert" className="text-sm text-red-700">{editError}</p>}
        <div className="flex justify-end gap-2"><button type="button" className="btn-ghost" onClick={() => setStockToEdit(null)}>Batal</button><button type="submit" className="btn-primary" disabled={!cloudReady}>Simpan perubahan</button></div>
      </form>
    </Modal>
    <Modal open={Boolean(stockToDelete)} onClose={() => setStockToDelete(null)} title="Hapus catatan stok">
      {stockToDelete && <div className="space-y-4"><p className="text-sm text-ink-700">Hapus catatan stok {canonicalStoneType(stockToDelete.type)} sebanyak <b>{number(stockToDelete.quantityKg)} kg</b>?</p><div className="flex justify-end gap-2"><button type="button" className="btn-ghost" onClick={() => setStockToDelete(null)}>Batal</button><button type="button" className="btn-danger" disabled={!cloudReady} onClick={confirmDeleteStock}><Trash2 size={16} /> Hapus catatan</button></div></div>}
    </Modal>
    <Modal open={Boolean(saleToEdit)} onClose={() => setSaleToEdit(null)} title="Edit penjualan batu">
      <form onSubmit={saveSaleEdit} className="space-y-4">
        <div><label className="label" htmlFor="edit-sale-date">Tanggal</label><input id="edit-sale-date" className="input" type="date" value={saleEditForm.date} onChange={(e) => setSaleEditForm({ ...saleEditForm, date: e.target.value })} required /></div>
        <div><label className="label" htmlFor="edit-sale-type">Jenis batu</label><select id="edit-sale-type" className="input" value={saleEditForm.type} onChange={(e) => setSaleEditForm({ ...saleEditForm, type: e.target.value })}>{STONE_TYPES.map((type) => <option key={type}>{type}</option>)}</select></div>
        <div><label className="label" htmlFor="edit-sale-driver">Nama sopir</label><input id="edit-sale-driver" list="stone-driver-options" className="input" value={saleEditForm.driverName} onChange={(e) => setSaleEditForm({ ...saleEditForm, driverName: e.target.value })} required /></div>
        <div><label className="label" htmlFor="edit-sale-kg">Berat bersih (kg)</label><input id="edit-sale-kg" className="input" inputMode="decimal" value={saleEditForm.netKg} onChange={(e) => setSaleEditForm({ ...saleEditForm, netKg: formatKgInput(e.target.value) })} required /></div>
        <div><label className="label" htmlFor="edit-sale-price">Harga jual per kg (Rp)</label><input id="edit-sale-price" className="input" inputMode="numeric" value={saleEditForm.pricePerKg} onChange={(e) => setSaleEditForm({ ...saleEditForm, pricePerKg: formatRupiahInput(e.target.value) })} required /></div>
        <div><label className="label" htmlFor="edit-sale-payment">Pembayaran</label><select id="edit-sale-payment" className="input" value={saleEditForm.paymentMethod} onChange={(e) => setSaleEditForm({ ...saleEditForm, paymentMethod: e.target.value, paymentStatus: e.target.value !== 'transfer' ? saleEditForm.paymentStatus : saleToEdit?.paymentMethod === 'transfer' ? stonePaymentStatus(saleToEdit) : 'pending' })}><option value="cash">Tunai</option><option value="transfer">Transfer</option></select>{saleEditForm.paymentMethod === 'transfer' ? <p className="mt-1 text-xs text-ink-500">Status: {saleEditForm.paymentStatus === 'paid' ? 'Lunas' : 'Menunggu konfirmasi owner'}</p> : <div className="mt-3"><label className="label" htmlFor="edit-sale-status">Status pembayaran</label><select id="edit-sale-status" className="input" value={saleEditForm.paymentStatus} onChange={(e) => setSaleEditForm({ ...saleEditForm, paymentStatus: e.target.value })}><option value="paid">Lunas</option><option value="pending">Menunggu pembayaran</option></select></div>}</div>
        <div><label className="label" htmlFor="edit-sale-note">Catatan owner (opsional)</label><textarea id="edit-sale-note" className="input min-h-24" value={saleEditForm.note} onChange={(e) => setSaleEditForm({ ...saleEditForm, note: e.target.value })} placeholder="Tambahkan keterangan untuk penjualan ini" /></div>
        {saleEditError && <p role="alert" className="text-sm text-red-700">{saleEditError}</p>}
        <div className="flex justify-end gap-2"><button type="button" className="btn-ghost" onClick={() => setSaleToEdit(null)}>Batal</button><button type="submit" className="btn-primary" disabled={!cloudReady}>Simpan perubahan</button></div>
      </form>
    </Modal>
    <Modal open={Boolean(saleToDelete)} onClose={() => setSaleToDelete(null)} title="Hapus catatan penjualan">
      {saleToDelete && <div className="space-y-4"><p className="text-sm text-ink-700">Hapus penjualan {canonicalStoneType(saleToDelete.type)} sebanyak <b>{number(saleToDelete.netKg)} kg</b>? Jumlah tersebut akan kembali ke stok tersedia.</p><div className="flex justify-end gap-2"><button type="button" className="btn-ghost" onClick={() => setSaleToDelete(null)}>Batal</button><button type="button" className="btn-danger" disabled={!cloudReady} onClick={confirmDeleteSale}><Trash2 size={16} /> Hapus penjualan</button></div></div>}
    </Modal>
  </main>
}

function StoneMetric({ label, value, highlight = false }) {
  return <article className={`rounded-xl border px-4 py-3 ${highlight ? 'border-plantation-800/15 bg-plantation-950 text-white' : 'border-ink-900/8 bg-white text-ink-700'}`}>
    <p className={`text-xs ${highlight ? 'text-white/65' : 'text-ink-500'}`}>{label}</p>
    <p className="mt-1 font-display text-xl">{value}</p>
  </article>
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
