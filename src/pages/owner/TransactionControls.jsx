import React, { useState } from 'react'
import { Check, ShieldCheck, X } from 'lucide-react'
import { useAuth } from '../../context/AuthContext'
import { useData } from '../../context/DataContext'
import { formatRupiah, formatShortDate } from '../../lib/dateUtils'
import Modal from '../../components/Modal'

export default function TransactionControls() {
  const [cashEditDecision, setCashEditDecision] = useState(null)
  const { currentUser, admins } = useAuth()
  const {
    transactions,
    supplierMap,
    cancellationRequests,
    resolveCancellation,
    cashLoans,
    cashUnlockRequests,
    resolveCashUnlock,
  } = useData()
  const names = Object.fromEntries([...admins, currentUser].filter(Boolean).map((user) => [user.id, user.name]))
  const pending = cancellationRequests.filter((request) => request.status === 'pending')
  const pendingLoanDeletions = pending.filter((request) => request.kind === 'cashLoanDeletion')
  const pendingCashEdits = pending
    .filter((request) => request.kind === 'cashInitialEdit')
    .filter((request) => !pending.some((other) => other.kind === 'cashInitialEdit' && other.date === request.date && other.createdAt > request.createdAt))
  const pendingTransactionCancellations = pending.filter((request) => !['cashLoanDeletion', 'cashInitialEdit'].includes(request.kind))
  const pendingUnlocks = cashUnlockRequests.filter((request) => request.status === 'pending')
  function decideUnlock(request, decision) {
    const decisionReason = window.prompt(decision === 'approved' ? 'Catatan keputusan (opsional):' : 'Alasan penolakan:')
    if (decisionReason === null) return
    resolveCashUnlock(request.id, decision, currentUser.id, decisionReason)
  }

  return <div className="max-w-5xl mx-auto px-4 py-6 md:px-8 md:py-10">
    <div className="mb-6"><p className="text-xs font-semibold uppercase tracking-[0.16em] text-gold-600">Kontrol owner</p><h1 className="mt-1 text-2xl font-display">Persetujuan transaksi</h1><p className="mt-1 text-sm text-ink-500">Tinjau perubahan kas awal, penghapusan pinjaman, pembatalan transaksi, dan buka kas.</p></div>

    <section className="card mb-6 overflow-hidden">
      <div className="flex items-center gap-2 border-b border-ink-900/10 px-5 py-4"><ShieldCheck size={18} className="text-plantation-700" /><h2 className="font-medium text-ink-700">Permintaan penghapusan pinjaman ({pendingLoanDeletions.length})</h2></div>
      {pendingLoanDeletions.length === 0 ? <p className="px-5 py-7 text-center text-sm text-ink-500">Tidak ada permintaan penghapusan pinjaman yang menunggu.</p> : <div className="divide-y divide-ink-900/10">{pendingLoanDeletions.map((request) => {
        const loan = cashLoans.find((item) => item.id === request.cashLoanId)
        return <div key={request.id} className="flex flex-wrap items-center justify-between gap-4 px-5 py-4">
          <div className="min-w-0"><p className="font-medium text-ink-800">{loan?.name || 'Pinjaman tidak ditemukan'} <span className="font-normal text-ink-500">— {loan ? `${formatShortDate(loan.date)} · ${formatRupiah(loan.amount)}` : ''}</span></p><p className="mt-1 text-sm text-ink-600">Alasan penghapusan: {request.reason}</p><p className="mt-1 text-xs text-ink-500">Diajukan oleh {names[request.requestedBy] || request.requestedBy} · {new Date(request.createdAt).toLocaleString('id-ID')}</p></div>
          <div className="flex gap-2"><button type="button" onClick={() => resolveCancellation(request.id, 'rejected', currentUser.id)} className="btn-ghost !px-3 !py-2 text-xs"><X size={15} /> Tolak</button><button type="button" onClick={() => resolveCancellation(request.id, 'approved', currentUser.id)} className="btn-danger !px-3 !py-2 text-xs"><Check size={15} /> Setujui hapus</button></div>
        </div>
      })}</div>}
    </section>
    {cashUnlockRequests.some((request) => request.status !== 'pending') && <section className="card mb-6 overflow-hidden"><div className="border-b border-ink-900/10 px-5 py-4"><h2 className="font-medium text-ink-700">Riwayat keputusan buka kas</h2></div><div className="divide-y divide-ink-900/10">{cashUnlockRequests.filter((request) => request.status !== 'pending').sort((a, b) => String(b.resolvedAt || b.createdAt).localeCompare(String(a.resolvedAt || a.createdAt))).map((request) => <div key={request.id} className="px-5 py-4"><p className="font-medium text-ink-800">{formatShortDate(request.date)} · {request.status === 'approved' ? 'Disetujui' : 'Ditolak'}</p><p className="mt-1 text-sm text-ink-600">Alasan admin: {request.reason || 'Tidak dicatat'}</p><p className="mt-1 text-sm text-ink-600">Catatan owner: {request.decisionReason || 'Tidak dicatat'}</p><p className="mt-1 text-xs text-ink-500">Diputuskan oleh {names[request.resolvedBy] || request.resolvedBy || 'Tidak dicatat'} · {request.resolvedAt ? new Date(request.resolvedAt).toLocaleString('id-ID') : 'Waktu tidak dicatat'}</p></div>)}</div></section>}

    <section className="card mb-6 overflow-hidden">
      <div className="flex items-center gap-2 border-b border-ink-900/10 px-5 py-4"><ShieldCheck size={18} className="text-plantation-700" /><h2 className="font-medium text-ink-700">Permintaan perubahan kas awal ({pendingCashEdits.length})</h2></div>
      {pendingCashEdits.length === 0 ? <p className="px-5 py-7 text-center text-sm text-ink-500">Tidak ada permintaan perubahan kas yang menunggu.</p> : <div className="divide-y divide-ink-900/10">{pendingCashEdits.map((request) => <div key={request.id} className="flex flex-wrap items-center justify-between gap-4 px-5 py-4"><div><p className="font-medium text-ink-800">Kas awal {formatShortDate(request.date)}</p><p className="mt-1 text-sm text-ink-700">{request.oldAmount === null ? 'Belum diatur' : formatRupiah(request.oldAmount)} <span className="text-ink-400">→</span> <b>{formatRupiah(request.newAmount)}</b></p><p className="mt-1 text-sm text-ink-600">Alasan: {request.reason}</p><p className="mt-1 text-xs text-ink-500">Diajukan oleh {names[request.requestedBy] || request.requestedBy} · {new Date(request.createdAt).toLocaleString('id-ID')}</p></div><button type="button" onClick={() => setCashEditDecision(request)} className="btn-primary !px-3 !py-2 text-xs"><ShieldCheck size={15} /> Tinjau permintaan</button></div>)}</div>}
    </section>

    <section className="card mb-6 overflow-hidden">
      <div className="flex items-center gap-2 border-b border-ink-900/10 px-5 py-4"><ShieldCheck size={18} className="text-plantation-700" /><h2 className="font-medium text-ink-700">Permintaan buka kas ({pendingUnlocks.length})</h2></div>
      {pendingUnlocks.length === 0 ? <p className="px-5 py-7 text-center text-sm text-ink-500">Tidak ada permintaan buka kas yang menunggu.</p> : <div className="divide-y divide-ink-900/10">{pendingUnlocks.map((request) => <div key={request.id} className="flex flex-wrap items-center justify-between gap-4 px-5 py-4"><div><p className="font-medium text-ink-800">Buka kas {formatShortDate(request.date)}</p><p className="mt-1 text-sm text-ink-600">Alasan: {request.reason}</p><p className="mt-1 text-xs text-ink-500">Diajukan oleh {names[request.requestedBy] || request.requestedBy} · {new Date(request.createdAt).toLocaleString('id-ID')}</p></div><div className="flex gap-2"><button type="button" onClick={() => decideUnlock(request, 'rejected')} className="btn-ghost !px-3 !py-2 text-xs"><X size={15} /> Tolak</button><button type="button" onClick={() => decideUnlock(request, 'approved')} className="btn-primary !px-3 !py-2 text-xs"><Check size={15} /> Setujui buka kas</button></div></div>)}</div>}
    </section>

    <section className="card mb-6 overflow-hidden">
      <div className="flex items-center gap-2 border-b border-ink-900/10 px-5 py-4"><ShieldCheck size={18} className="text-plantation-700" /><h2 className="font-medium text-ink-700">Pembatalan transaksi ({pendingTransactionCancellations.length})</h2></div>
      {pendingTransactionCancellations.length === 0 ? <p className="px-5 py-7 text-center text-sm text-ink-500">Tidak ada permintaan pembatalan transaksi yang menunggu.</p> : <div className="divide-y divide-ink-900/10">{pendingTransactionCancellations.map((request) => {
        const transaction = transactions.find((item) => item.id === request.transactionId)
        return <div key={request.id} className="flex flex-wrap items-center justify-between gap-4 px-5 py-4"><div><p className="font-medium text-ink-800">{transaction?.name || supplierMap[transaction?.supplierId]?.name || 'Transaksi tidak ditemukan'} <span className="font-normal text-ink-500">— {transaction ? `${Number(transaction.grossKg ?? transaction.weightKg ?? 0).toLocaleString('id-ID')} kg kotor · ${Number(transaction.netKg ?? transaction.weightKg ?? 0).toLocaleString('id-ID')} kg bersih · ${formatRupiah(transaction.total)}` : ''}</span></p><p className="mt-1 text-sm text-ink-600">Alasan: {request.reason}</p><p className="mt-1 text-xs text-ink-500">Diajukan oleh {names[request.requestedBy] || request.requestedBy} · {new Date(request.createdAt).toLocaleString('id-ID')}</p></div><div className="flex gap-2"><button type="button" onClick={() => resolveCancellation(request.id, 'rejected', currentUser.id)} className="btn-ghost !px-3 !py-2 text-xs"><X size={15} /> Tolak</button><button type="button" onClick={() => resolveCancellation(request.id, 'approved', currentUser.id)} className="btn-danger !px-3 !py-2 text-xs"><Check size={15} /> Setujui batal</button></div></div>
      })}</div>}
    </section>
    <Modal open={!!cashEditDecision} onClose={() => setCashEditDecision(null)} title="Konfirmasi perubahan kas">
      {cashEditDecision && <div className="space-y-4"><p className="text-sm text-ink-700">Perubahan baru berlaku setelah Anda memilih <b>Setujui perubahan</b>.</p><div className="rounded-lg bg-ink-900/5 p-4"><p className="text-xs text-ink-500">Kas awal · {formatShortDate(cashEditDecision.date)}</p><p className="mt-1 font-medium text-ink-800">{cashEditDecision.oldAmount === null ? 'Belum diatur' : formatRupiah(cashEditDecision.oldAmount)} <span className="text-ink-400">→</span> {formatRupiah(cashEditDecision.newAmount)}</p><p className="mt-3 text-sm text-ink-600">Alasan: {cashEditDecision.reason}</p><p className="mt-2 text-xs text-ink-500">Diajukan oleh {names[cashEditDecision.requestedBy] || cashEditDecision.requestedBy}</p></div><div className="flex flex-wrap justify-end gap-2"><button type="button" onClick={() => { resolveCancellation(cashEditDecision.id, 'rejected', currentUser.id); setCashEditDecision(null) }} className="btn-ghost !px-3 !py-2 text-xs"><X size={15} /> Tolak</button><button type="button" onClick={() => { resolveCancellation(cashEditDecision.id, 'approved', currentUser.id); setCashEditDecision(null) }} className="btn-primary !px-3 !py-2 text-xs"><Check size={15} /> Setujui perubahan</button></div></div>}
    </Modal>
  </div>
}
