import React, { useMemo, useState } from 'react'
import { Download, HandCoins, Pencil, Save, Trash2 } from 'lucide-react'
import jsPDF from 'jspdf'
import autoTable from 'jspdf-autotable'
import { useData } from '../../context/DataContext'
import { useAuth } from '../../context/AuthContext'
import StatCard from '../../components/StatCard'
import { addDays, formatRupiah, formatShortDate, startOfWeek, toDateKey } from '../../lib/dateUtils'
import Modal from '../../components/Modal'
import { CASH_OUT_CATEGORIES, cashOutCategory, loanRemaining, loanStatus } from '../../lib/cashOut'

const QUICK_RANGES = ['Hari ini', 'Minggu ini', 'Bulan ini', 'Tahun ini', '30 hari terakhir']

function getRange(label) {
  const now = new Date()
  const today = toDateKey(now)
  if (label === 'Hari ini') return [today, today]
  if (label === 'Minggu ini') return [toDateKey(startOfWeek(now)), today]
  if (label === 'Bulan ini') return [`${today.slice(0, 7)}-01`, today]
  if (label === 'Tahun ini') return [`${today.slice(0, 4)}-01-01`, today]
  return [toDateKey(addDays(now, -29)), today]
}

function exportCsv(loans, admins) {
  const rows = [
    ['Tanggal kas', 'Tanggal kejadian', 'Kategori', 'Nama penerima', 'Nominal', 'Sisa utang', 'Status', 'Catatan', 'Dicatat oleh'],
    ...loans.map((loan) => [
      loan.date,
      loan.relatedDate || '',
      cashOutCategory(loan),
      loan.name,
      loan.amount,
      cashOutCategory(loan) === 'Pinjaman' ? loanRemaining(loan) : '',
      cashOutCategory(loan) === 'Pinjaman' ? loanStatus(loan) : '',
      loan.reason,
      admins.find((admin) => admin.id === loan.adminId)?.name || 'Admin',
    ]),
  ]
  const quote = (value) => `"${String(value ?? '').replaceAll('"', '""')}"`
  const csv = '\uFEFF' + rows.map((row) => row.map(quote).join(';')).join('\r\n')
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8;' }))
  const link = document.createElement('a')
  link.href = url
  link.download = 'laporan-kas-keluar.csv'
  link.click()
  URL.revokeObjectURL(url)
}

function exportPdf(loans, admins, range) {
  const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' })
  pdf.setFontSize(14)
  pdf.text('Laporan Kas Keluar', 14, 15)
  pdf.setFontSize(9)
  pdf.text(`${formatShortDate(range[0])} — ${formatShortDate(range[1])}`, 14, 22)
  autoTable(pdf, {
    startY: 28,
    head: [['Tanggal kas', 'Tanggal kejadian', 'Kategori', 'Nama penerima', 'Nominal', 'Sisa utang', 'Status', 'Catatan', 'Dicatat oleh']],
    body: loans.map((loan) => [
      formatShortDate(loan.date),
      loan.relatedDate ? formatShortDate(loan.relatedDate) : '—',
      cashOutCategory(loan),
      loan.name || '—',
      formatRupiah(loan.amount),
      cashOutCategory(loan) === 'Pinjaman' ? formatRupiah(loanRemaining(loan)) : '—',
      cashOutCategory(loan) === 'Pinjaman' ? loanStatus(loan) : '—',
      loan.reason || '—',
      admins.find((admin) => admin.id === loan.adminId)?.name || 'Admin',
    ]),
    theme: 'grid',
    styles: { fontSize: 8, cellPadding: 2.5, overflow: 'linebreak' },
    headStyles: { fillColor: [58, 107, 88], textColor: 255, fontStyle: 'bold' },
  })
  pdf.save(`laporan-kas-keluar-${range[0]}_${range[1]}.pdf`)
}

export default function CashLoanReport() {
  const { cashLoans, editCashLoan, deleteCashLoan, addCashLoanRepayment } = useData()
  const { admins, currentUser } = useAuth()
  const [range, setRange] = useState(() => getRange('Bulan ini'))
  const [activeQuick, setActiveQuick] = useState('Bulan ini')
  const [editTarget, setEditTarget] = useState(null)
  const [editForm, setEditForm] = useState(null)
  const [formError, setFormError] = useState('')
  const [deleteTarget, setDeleteTarget] = useState(null)
  const [repaymentTarget, setRepaymentTarget] = useState(null)
  const [repaymentForm, setRepaymentForm] = useState({ date: toDateKey(new Date()), amount: '', note: '' })
  const [repaymentError, setRepaymentError] = useState('')

  const filtered = useMemo(() => cashLoans
    .filter((loan) => loan.date >= range[0] && loan.date <= range[1])
    .sort((a, b) => a.date.localeCompare(b.date) || String(a.createdAt || '').localeCompare(String(b.createdAt || ''))), [cashLoans, range])
  const total = filtered.reduce((sum, loan) => sum + Number(loan.amount || 0), 0)
  const categoryTotals = CASH_OUT_CATEGORIES.map((category) => ({ category, amount: filtered.filter((item) => cashOutCategory(item) === category).reduce((sum, item) => sum + Number(item.amount || 0), 0) }))

  return <div className="mx-auto max-w-6xl px-4 py-6 md:px-8 md:py-10">
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div>
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-gold-600">Laporan kas</p>
        <h1 className="mt-1 text-2xl font-display">Kas Keluar</h1>
        <p className="mt-1 text-sm text-ink-500">{formatShortDate(range[0])} — {formatShortDate(range[1])}</p>
      </div>
      <div className="flex flex-wrap gap-2">
        <button className="btn-ghost" onClick={() => exportCsv(filtered, admins)}><Download size={16} /> Ekspor CSV</button>
        <button className="btn-primary" onClick={() => exportPdf(filtered, admins, range)}><Download size={16} /> Unduh PDF</button>
      </div>
    </div>

    <section className="card mb-6 p-5">
      <div className="mb-4 flex flex-wrap gap-2">
        {QUICK_RANGES.map((label) => <button key={label} onClick={() => { setActiveQuick(label); setRange(getRange(label)) }} className={`rounded-full border px-3.5 py-1.5 text-xs font-medium transition-colors ${activeQuick === label ? 'border-plantation-900 bg-plantation-900 text-paper-50' : 'border-ink-900/15 text-ink-700 hover:bg-paper-100'}`}>{label}</button>)}
      </div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div><label className="label" htmlFor="loan-report-from">Dari tanggal</label><input id="loan-report-from" type="date" className="input" value={range[0]} onChange={(event) => { setActiveQuick(null); setRange([event.target.value, range[1]]) }} /></div>
        <div><label className="label" htmlFor="loan-report-to">Sampai tanggal</label><input id="loan-report-to" type="date" className="input" value={range[1]} onChange={(event) => { setActiveQuick(null); setRange([range[0], event.target.value]) }} /></div>
      </div>
    </section>

    <div className="mb-6 grid gap-4 sm:grid-cols-2">
      <StatCard label="Jumlah kas keluar" value={filtered.length.toLocaleString('id-ID')} icon={<HandCoins size={17} />} />
      <StatCard label="Total kas keluar" value={formatRupiah(total)} tone="gold" icon={<HandCoins size={17} />} />
    </div>

    <section className="card mb-6 p-5"><h2 className="font-display text-lg text-plantation-950">Total per kategori</h2><div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{categoryTotals.map((item) => <div key={item.category} className="rounded-xl border border-plantation-900/10 bg-paper-50 px-4 py-3"><p className="text-xs text-ink-500">{item.category}</p><p className="mt-1 font-display text-lg text-plantation-950">{formatRupiah(item.amount)}</p></div>)}</div></section>

    <section className="card overflow-hidden">
      <div className="border-b border-ink-900/8 px-5 py-4">
        <h2 className="text-sm font-semibold text-ink-700">Rincian kas keluar</h2>
        <p className="mt-1 text-xs text-ink-500">Nominal mengurangi kas pada tanggal kas. Pembelian yang ditalangi tetap tercatat pada tanggal pembelian aslinya.</p>
      </div>
      {filtered.length === 0 ? <p className="px-5 py-12 text-center text-sm text-ink-500">Tidak ada kas keluar pada rentang tanggal ini.</p> : <div className="table-scroll"><table className="w-full">
        <thead><tr><th className="table-head">No.</th><th className="table-head">Tanggal kas</th><th className="table-head">Tanggal kejadian</th><th className="table-head">Kategori</th><th className="table-head">Nama penerima</th><th className="table-head">Nominal</th><th className="table-head">Sisa utang / status</th><th className="table-head">Catatan / alasan</th><th className="table-head">Dicatat oleh</th><th className="table-head">Aksi</th></tr></thead>
        <tbody>{filtered.map((loan, index) => <tr key={loan.id}>
          <td className="table-cell text-ink-500">{index + 1}</td>
          <td className="table-cell whitespace-nowrap">{formatShortDate(loan.date)}</td>
          <td className="table-cell whitespace-nowrap">{loan.relatedDate ? formatShortDate(loan.relatedDate) : '—'}</td>
          <td className="table-cell">{cashOutCategory(loan)}</td>
          <td className="table-cell font-medium">{loan.name || '—'}</td>
          <td className="table-cell font-semibold text-plantation-900">{formatRupiah(loan.amount)}</td>
          <td className="table-cell">{cashOutCategory(loan) === 'Pinjaman' ? <>{formatRupiah(loanRemaining(loan))}<span className="mt-1 block text-xs text-ink-500">{loanStatus(loan)}</span>{(loan.repayments || []).map((payment) => <span key={payment.id} className="mt-1 block text-[11px] text-ink-500">{formatShortDate(payment.date)} · {formatRupiah(payment.amount)}{payment.note ? ` · ${payment.note}` : ''}</span>)}</> : '—'}</td>
          <td className="table-cell text-ink-600">{loan.reason || '—'}</td>
          <td className="table-cell text-ink-500">{admins.find((admin) => admin.id === loan.adminId)?.name || 'Admin'}</td>
          <td className="table-cell"><div className="flex items-center gap-1">{cashOutCategory(loan) === 'Pinjaman' && loanRemaining(loan) > 0 && <button type="button" onClick={() => { setRepaymentTarget(loan); setRepaymentForm({ date: toDateKey(new Date()), amount: '', note: '' }); setRepaymentError('') }} className="rounded-md px-2 py-1 text-xs font-medium text-plantation-800 hover:bg-plantation-50">Catat bayar</button>}<button type="button" onClick={() => { setEditTarget(loan); setEditForm({ date: loan.date, category: cashOutCategory(loan), name: loan.name || '', amount: String(loan.amount ?? ''), reason: loan.reason || '' }); setFormError('') }} className="rounded-md p-2 text-ink-500 transition hover:bg-plantation-700/10 hover:text-plantation-800" title="Edit kas keluar" aria-label={`Edit kas keluar ${loan.name}`}><Pencil size={16} /></button><button type="button" onClick={() => setDeleteTarget(loan)} className="rounded-md p-2 text-ink-500 transition hover:bg-red-50 hover:text-red-700" title="Hapus kas keluar" aria-label={`Hapus kas keluar ${loan.name}`}><Trash2 size={16} /></button></div></td>
        </tr>)}</tbody>
      </table></div>}
    </section>
    <Modal open={!!editTarget} onClose={() => { setEditTarget(null); setEditForm(null); setFormError('') }} title="Edit kas keluar">
      {editForm && <form className="space-y-4" onSubmit={(event) => { event.preventDefault(); const result = editCashLoan(editTarget.id, editForm, currentUser.id); if (!result?.ok) return setFormError(result?.message || 'Perubahan gagal disimpan.'); setEditTarget(null); setEditForm(null) }}><p className="text-sm text-ink-600">Perubahan nominal akan memperbarui perhitungan saldo kas.</p><div className="grid gap-4 sm:grid-cols-2"><Field label="Kategori"><select className="input" value={editForm.category} onChange={(event) => setEditForm({ ...editForm, category: event.target.value })}>{CASH_OUT_CATEGORIES.map((category) => <option key={category}>{category}</option>)}</select></Field><Field label="Tanggal kas dipotong"><input type="date" className="input" value={editForm.date} onChange={(event) => setEditForm({ ...editForm, date: event.target.value })} /></Field><Field label="Nama peminjam"><input className="input" value={editForm.name} onChange={(event) => setEditForm({ ...editForm, name: event.target.value })} /></Field><Field label="Nominal (Rp)"><input type="number" min="1" step="1" className="input" value={editForm.amount} onChange={(event) => setEditForm({ ...editForm, amount: event.target.value })} /></Field><Field label="Alasan / catatan"><input className="input" value={editForm.reason} onChange={(event) => setEditForm({ ...editForm, reason: event.target.value })} /></Field></div>{formError && <p role="alert" className="text-sm text-red-700">{formError}</p>}<div className="flex justify-end gap-3"><button type="button" className="btn-ghost" onClick={() => setEditTarget(null)}>Batal</button><button type="submit" className="btn-primary"><Save size={16} /> Simpan</button></div></form>}
    </Modal>
    <Modal open={!!repaymentTarget} onClose={() => setRepaymentTarget(null)} title="Catat pembayaran pinjaman"><form className="space-y-4" onSubmit={(event) => { event.preventDefault(); const result = addCashLoanRepayment(repaymentTarget.id, { ...repaymentForm, amount: Number(repaymentForm.amount), actorId: currentUser.id }); if (!result.ok) return setRepaymentError(result.message); setRepaymentTarget(null) }}><p className="text-sm text-ink-600">Sisa utang: <b>{formatRupiah(repaymentTarget ? loanRemaining(repaymentTarget) : 0)}</b>. Penerimaan menambah kas pada tanggal pembayaran.</p><Field label="Tanggal pembayaran"><input type="date" className="input" value={repaymentForm.date} onChange={(event) => setRepaymentForm({ ...repaymentForm, date: event.target.value })} required /></Field><Field label="Nominal (Rp)"><input type="number" min="1" max={repaymentTarget ? loanRemaining(repaymentTarget) : undefined} className="input" value={repaymentForm.amount} onChange={(event) => setRepaymentForm({ ...repaymentForm, amount: event.target.value })} required /></Field><Field label="Catatan"><input className="input" value={repaymentForm.note} onChange={(event) => setRepaymentForm({ ...repaymentForm, note: event.target.value })} /></Field>{repaymentError && <p role="alert" className="text-sm text-red-700">{repaymentError}</p>}<div className="flex justify-end gap-3"><button type="button" className="btn-ghost" onClick={() => setRepaymentTarget(null)}>Batal</button><button type="submit" className="btn-primary"><Save size={16} /> Simpan pembayaran</button></div></form></Modal>
    <Modal open={!!deleteTarget} onClose={() => setDeleteTarget(null)} title="Hapus kas keluar">
      {deleteTarget && <div className="space-y-4"><p className="text-sm text-ink-700">Yakin menghapus kas keluar <b>{deleteTarget.name}</b> sebesar <b>{formatRupiah(deleteTarget.amount)}</b>? Saldo kas pada tanggal pinjaman akan dihitung ulang.</p><div className="flex justify-end gap-3"><button type="button" className="btn-ghost" onClick={() => setDeleteTarget(null)}>Batal</button><button type="button" className="btn-danger" onClick={() => { const result = deleteCashLoan(deleteTarget.id, currentUser.id); if (result?.ok) setDeleteTarget(null) }}><Trash2 size={16} /> Hapus</button></div></div>}
    </Modal>
  </div>
}

function Field({ label, children }) { return <label className="block"><span className="label">{label}</span>{children}</label> }
