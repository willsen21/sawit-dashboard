import React, { useState } from 'react'
import { CheckCircle2, ClipboardList, Clock3, Download, FileX2, Search } from 'lucide-react'
import { useAuth } from '../../context/AuthContext'
import { useData } from '../../context/DataContext'
import { formatRupiah, formatShortDate, todayKey } from '../../lib/dateUtils'
import Modal from '../../components/Modal'
import TablePagination from '../../components/TablePagination'
import { useLocation } from 'react-router-dom'
import { deductionPercentLabel, reportedPurchasePrice, reportedPurchaseTotal } from '../../lib/purchaseCalculations'
import { downloadXlsx } from '../../lib/xlsxExport'

const TABLE_PAGE_SIZE = 21
const paymentMethodLabel = (method) => method === 'transfer' ? 'Transfer' : method === 'personal' ? 'Talangan pribadi' : method === 'cash' ? 'Kas Kebun' : 'Tidak dicatat'

export default function PurchaseHistory() {
  const { pathname } = useLocation()
  const kind = pathname.endsWith('/brondolan') ? 'brondolan' : 'buah'
  const { currentUser } = useAuth()
  const { supplierMap, transactions, updateTransaction, requestCancellation, cancellationRequests, getCashSummary } = useData()
  const [statusFilter, setStatusFilter] = useState('all')
  const [page, setPage] = useState(1)
  const [search, setSearch] = useState('')
  const [paymentTarget, setPaymentTarget] = useState(null)
  const [cancellationTarget, setCancellationTarget] = useState(null)
  const [cancellationReason, setCancellationReason] = useState('')
  const [requestError, setRequestError] = useState('')
  const [dateFrom, setDateFrom] = useState(todayKey())
  const [dateTo, setDateTo] = useState(todayKey())
  const isSingleDate = dateFrom === dateTo
  const summary = isSingleDate ? getCashSummary(dateFrom) : null
  const isLocked = summary?.status === 'locked'
  const allRows = transactions.filter((item) => item.date >= dateFrom && item.date <= dateTo && (kind === 'brondolan' ? item.kind === 'brondolan' : (item.kind || 'buah') === 'buah')).sort((a, b) => String(a.date).localeCompare(String(b.date)) || String(a.time || '').localeCompare(String(b.time || '')))
  const rows = allRows.filter((item) => {
    const statusMatches = statusFilter === 'all' || (item.paymentStatus || 'paid') === statusFilter
    const name = item.name || supplierMap[item.supplierId]?.name || ''
    return statusMatches && name.toLocaleLowerCase('id-ID').includes(search.trim().toLocaleLowerCase('id-ID'))
  })
  const pageCount = Math.max(1, Math.ceil(rows.length / TABLE_PAGE_SIZE))
  const visibleRows = rows.slice((page - 1) * TABLE_PAGE_SIZE, page * TABLE_PAGE_SIZE)
  const activeRows = rows.filter((item) => item.status !== 'voided')
  const totalGrossWeight = activeRows.reduce((sum, item) => sum + Number(item.grossKg ?? item.weightKg ?? 0), 0)
  const totalWeight = activeRows.reduce((sum, item) => sum + Number(item.netKg ?? item.weightKg ?? 0), 0)
  const totalAmount = activeRows.reduce((sum, item) => sum + reportedPurchaseTotal(item, supplierMap, kind), 0)

  function confirmPayment() {
    if (!paymentTarget) return
    updateTransaction(paymentTarget.id, { paymentStatus: 'paid' }, currentUser.id)
    setPaymentTarget(null)
  }

  function submitCancellation(event) {
    event.preventDefault()
    if (!cancellationTarget || !cancellationReason.trim()) return setRequestError('Alasan pembatalan wajib diisi.')
    const result = requestCancellation({ transactionId: cancellationTarget.id, reason: cancellationReason, requestedBy: currentUser.id })
    if (!result.ok) return setRequestError(result.message)
    setCancellationTarget(null)
    setCancellationReason('')
    setRequestError('')
  }

  function exportFiltered() {
    const columns = [
      ...(dateFrom !== dateTo ? [{ key: 'date', label: 'Tanggal' }] : []),
      { key: 'time', label: 'Jam' },
      ...(kind === 'buah' ? [{ key: 'cv', label: 'CV' }] : []),
      { key: 'name', label: 'Nama penjual' },
      { key: 'grossKg', label: 'Berat kotor (kg)' },
      { key: 'netKg', label: 'Berat bersih (kg)' },
      { key: 'pricePerKg', label: 'Harga/kg (Rp)' },
      { key: 'total', label: 'Total (Rp)' },
      { key: 'method', label: 'Metode pembayaran' },
      { key: 'status', label: 'Status pembayaran' },
      { key: 'note', label: 'Catatan' },
    ]
    const exportRows = rows.map((item) => ({
      date: item.date ? formatShortDate(item.date) : 'Tidak dicatat',
      time: item.time || 'Tidak dicatat',
      cv: item.cv || 'Belum dikategorikan',
      name: item.name || supplierMap[item.supplierId]?.name || 'Tidak dicatat',
      grossKg: Number(item.grossKg ?? item.weightKg ?? 0),
      netKg: Number(item.netKg ?? item.weightKg ?? 0),
      pricePerKg: reportedPurchasePrice(item, supplierMap, kind),
      total: reportedPurchaseTotal(item, supplierMap, kind),
      method: paymentMethodLabel(item.paymentMethod),
      status: item.status === 'voided' ? 'Dibatalkan' : (item.paymentStatus || 'paid') === 'unpaid' ? 'Belum bayar' : 'Sudah bayar',
      note: item.note || 'Tidak dicatat',
    }))
    const period = `${dateFrom}_${dateTo}`
    downloadXlsx(exportRows, columns, `riwayat-${kind}-${period}.xlsx`, kind === 'brondolan' ? 'Riwayat Brondolan' : 'Riwayat Pembelian')
  }

  const hasPendingCancellation = (id) => cancellationRequests.some((request) => request.transactionId === id && request.status === 'pending')
  const showAction = !isLocked
  const columnCount = 10 + (dateFrom !== dateTo ? 1 : 0) + 1 + (showAction ? 1 : 0)

  return <div className="mx-auto max-w-[1600px] px-4 py-6 md:px-8 md:py-10">
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div><p className="text-xs font-semibold uppercase tracking-[0.16em] text-gold-600">Riwayat · {kind === 'brondolan' ? 'Brondolan' : 'Buah'}</p><h1 className="mt-1 font-display text-2xl">Riwayat Pembelian {kind === 'brondolan' ? 'Brondolan' : 'Buah'}</h1><p className="mt-1 text-sm text-ink-500">{isSingleDate ? formatShortDate(dateFrom) : `${formatShortDate(dateFrom)} – ${formatShortDate(dateTo)}`}</p></div>
      <div className="flex flex-wrap items-end gap-3">
        <Field label="Dari tanggal"><input type="date" className="input !w-auto" value={dateFrom} max={dateTo} required onChange={(event) => { if (event.target.value) { setDateFrom(event.target.value); setPage(1) } }} /></Field>
        <Field label="Sampai tanggal"><input type="date" className="input !w-auto" value={dateTo} min={dateFrom} required onChange={(event) => { if (event.target.value) { setDateTo(event.target.value); setPage(1) } }} /></Field>
        <MiniStat label="Transaksi" value={activeRows.length} />
        <MiniStat label="Berat kotor" value={`${totalGrossWeight.toLocaleString('id-ID')} kg`} />
        <MiniStat label="Berat bersih" value={`${totalWeight.toLocaleString('id-ID')} kg`} />
        <MiniStat label="Total rupiah" value={formatRupiah(totalAmount)} />
        {isSingleDate && <MiniStat label="Sisa kas hari itu" value={formatRupiah(summary.remaining)} />}
      </div>
    </div>

    <div className="card overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-ink-900/8 px-5 py-4">
        <div className="flex items-center gap-2"><ClipboardList size={17} className="text-plantation-700" /><h2 className="text-sm font-medium text-ink-700">Daftar pembelian · {rows.length} catatan</h2></div>
        <div className="flex flex-wrap items-center gap-3">
          <label className="relative"><span className="sr-only">Cari nama penjual</span><Search size={15} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-ink-500" /><input className="input !w-52 !py-2 !pl-8 text-xs" value={search} onChange={(event) => { setSearch(event.target.value); setPage(1) }} placeholder="Cari nama penjual" /></label>
          <label className="flex items-center gap-2 text-xs text-ink-500" htmlFor="payment-filter">Status<select id="payment-filter" className="rounded-md border border-ink-900/15 bg-white px-2 py-1.5 text-xs text-ink-700" value={statusFilter} onChange={(event) => { setStatusFilter(event.target.value); setPage(1) }}><option value="all">Semua</option><option value="paid">Sudah bayar</option><option value="unpaid">Belum bayar</option></select></label>
          <button type="button" className="btn-ghost !px-3 !py-2 text-xs" disabled={!rows.length} onClick={exportFiltered}><Download size={15} /> Ekspor .xlsx</button>
        </div>
      </div>
      <div className="grid gap-3 p-3 md:hidden">{visibleRows.length ? visibleRows.map((item) => <article key={item.id} className={`rounded-xl border border-ink-900/10 bg-white p-4 ${item.status === 'voided' ? 'opacity-70' : ''}`}><div className="flex items-start justify-between gap-3"><div className="min-w-0"><p className="truncate font-semibold text-ink-900">{item.name || supplierMap[item.supplierId]?.name || 'Tidak dicatat'}</p><p className="mt-1 text-xs text-ink-500">{formatShortDate(item.date)} · {item.time || 'Tidak dicatat'}</p></div><PaymentBadge status={item.paymentStatus || 'paid'} voided={item.status === 'voided'} disabled={getCashSummary(item.date).status === 'locked' || currentUser?.role !== 'owner'} onConfirm={() => setPaymentTarget(item)} /></div><div className="mt-3 grid grid-cols-2 gap-2 border-t border-ink-900/8 pt-3 text-xs"><div><span className="block text-ink-500">Berat bersih</span><b className="mt-1 block text-sm text-ink-800">{Number(item.netKg ?? item.weightKg ?? 0).toLocaleString('id-ID')} kg</b>{kind === 'brondolan' && <span className="mt-0.5 block text-ink-500">Potongan {deductionPercentLabel(item)}</span>}</div><div><span className="block text-ink-500">Total</span><b className="mt-1 block text-sm text-plantation-900">{formatRupiah(reportedPurchaseTotal(item, supplierMap, kind))}</b></div></div><p className="mt-2 text-xs text-ink-500">{paymentMethodLabel(item.paymentMethod)}{item.note ? ` · ${item.note}` : ''}</p>{showAction && item.status !== 'voided' && <div className="mt-3 border-t border-ink-900/8 pt-3">{hasPendingCancellation(item.id) ? <span className="text-xs text-gold-600">Menunggu owner</span> : <button type="button" disabled={getCashSummary(item.date).status === 'locked'} onClick={() => setCancellationTarget(item)} className="btn-ghost !min-h-9 !px-3 !py-2 text-xs disabled:opacity-40"><FileX2 size={14} /> Ajukan pembatalan</button>}</div>}</article>) : <p className="rounded-lg bg-paper-100 px-4 py-8 text-center text-sm text-ink-500">Tidak ada pembelian sesuai filter.</p>}</div>
      <div className="hidden overflow-x-auto md:block"><table className="dense-table w-full">
        <thead><tr>
          <th className="table-head">No.</th>
          {dateFrom !== dateTo && <th className="table-head">Tanggal</th>}
          <th className="table-head">Jam</th>
          {kind === 'buah' && <th className="table-head">CV</th>}
          <th className="table-head">Nama penjual</th><th className="table-head">Status</th><th className="table-head">Metode pembayaran</th><th className="table-head">Berat kotor</th>{kind === 'brondolan' && <th className="table-head">Potongan</th>}<th className="table-head">Berat bersih</th><th className="table-head">Harga/kg</th><th className="table-head">Total</th><th className="table-head">Catatan</th>
          {showAction && <th className="table-head sticky right-0"><span className="sr-only">Aksi</span></th>}
        </tr></thead>
        <tbody>{rows.length === 0 ? <tr><td colSpan={columnCount} className="table-cell py-12 text-center text-ink-500">Tidak ada pembelian sesuai filter.</td></tr> : visibleRows.map((item, index) => <tr key={item.id} className={item.status === 'voided' ? 'bg-red-50/40' : ''}>
          <td className="table-cell text-ink-500">{(page - 1) * TABLE_PAGE_SIZE + index + 1}</td>
          {dateFrom !== dateTo && <td className="table-cell whitespace-nowrap">{formatShortDate(item.date)}</td>}
          <td className="table-cell">{item.time || 'Tidak dicatat'}</td>
          {kind === 'buah' && <td className="table-cell">{item.cv || 'Belum dikategorikan'}</td>}
          <td className="table-cell font-medium">{item.name || supplierMap[item.supplierId]?.name || 'Tidak dicatat'}</td>
          <td className="table-cell"><PaymentBadge status={item.paymentStatus || 'paid'} voided={item.status === 'voided'} disabled={getCashSummary(item.date).status === 'locked' || currentUser?.role !== 'owner'} onConfirm={() => setPaymentTarget(item)} /></td>
          <td className="table-cell">{paymentMethodLabel(item.paymentMethod)}</td>
          <td className="table-cell">{Number(item.grossKg ?? item.weightKg ?? 0).toLocaleString('id-ID')} kg</td>
          {kind === 'brondolan' && <td className="table-cell">{deductionPercentLabel(item)}</td>}
          <td className="table-cell">{Number(item.netKg ?? item.weightKg ?? 0).toLocaleString('id-ID')} kg</td>
          <td className="table-cell">{formatRupiah(reportedPurchasePrice(item, supplierMap, kind))}</td>
          <td className="table-cell font-medium">{formatRupiah(reportedPurchaseTotal(item, supplierMap, kind))}</td>
          <td className="table-cell">{item.note || 'Tidak dicatat'}</td>
          {showAction && <td className="table-cell sticky right-0 bg-white">{item.status === 'voided' ? <span className="text-xs text-red-700">Dibatalkan</span> : hasPendingCancellation(item.id) ? <span className="text-xs text-gold-600">Menunggu owner</span> : <button type="button" disabled={getCashSummary(item.date).status === 'locked'} onClick={() => setCancellationTarget(item)} className="rounded-md p-1.5 text-ink-500 hover:bg-red-50 hover:text-red-700 disabled:cursor-not-allowed disabled:opacity-40" title={getCashSummary(item.date).status === 'locked' ? 'Kas tanggal ini ditutup' : 'Ajukan pembatalan'}><FileX2 size={16} /></button>}</td>}
        </tr>)}</tbody>
      </table></div>
      <TablePagination page={page} pages={pageCount} onChange={setPage} pageSize={TABLE_PAGE_SIZE} />
    </div>

    <Modal open={!!paymentTarget} onClose={() => setPaymentTarget(null)} title="Konfirmasi pembayaran"><div className="space-y-4"><p className="text-sm leading-relaxed text-ink-700">Apakah pembelian dari <b>{paymentTarget?.name || supplierMap[paymentTarget?.supplierId]?.name || 'pemasok ini'}</b> sebesar <b>{formatRupiah(paymentTarget ? reportedPurchaseTotal(paymentTarget, supplierMap, kind) : 0)}</b> sudah dibayar?</p><div className="flex justify-end gap-3"><button type="button" className="btn-ghost" onClick={() => setPaymentTarget(null)}>Batal</button><button type="button" className="btn-primary" onClick={confirmPayment}><CheckCircle2 size={16} /> Sudah dibayar</button></div></div></Modal>
    <Modal open={!!cancellationTarget} onClose={() => { setCancellationTarget(null); setRequestError('') }} title="Ajukan pembatalan transaksi"><form onSubmit={submitCancellation} className="space-y-4"><p className="text-sm text-ink-700">Permintaan akan diperiksa owner. Transaksi tidak akan dihapus dari riwayat.</p><div><label className="label" htmlFor="cancellation-reason">Alasan pembatalan</label><textarea id="cancellation-reason" className="input min-h-24" value={cancellationReason} onChange={(event) => { setCancellationReason(event.target.value); setRequestError('') }} placeholder="Contoh: berat timbang salah input" autoFocus /></div>{requestError && <p className="text-sm text-red-700">{requestError}</p>}<button type="submit" className="btn-danger w-full"><FileX2 size={16} /> Kirim ke owner</button></form></Modal>
  </div>
}

function PaymentBadge({ status, voided, disabled, onConfirm }) {
  if (voided) return <span className="inline-flex rounded-full bg-red-100 px-2 py-1 text-xs font-medium text-red-700">Dibatalkan</span>
  if (status === 'unpaid') return <button type="button" disabled={disabled} onClick={onConfirm} title={disabled ? 'Kas hari ini sudah ditutup' : 'Klik untuk konfirmasi pembayaran'} className="inline-flex items-center gap-1 rounded-full bg-gold-400/15 px-2 py-1 text-xs font-medium text-gold-600 transition hover:bg-gold-400/30 disabled:cursor-default"><Clock3 size={13} /> Belum bayar</button>
  return <span className="inline-flex items-center gap-1 rounded-full bg-plantation-700/10 px-2 py-1 text-xs font-medium text-plantation-700"><CheckCircle2 size={13} /> Sudah bayar</span>
}
function MiniStat({ label, value }) { return <div className="card px-4 py-3"><p className="text-xs text-ink-500">{label}</p><p className="font-display text-lg text-plantation-900">{value}</p></div> }
function Field({ label, children }) { return <label className="block"><span className="label">{label}</span>{children}</label> }
