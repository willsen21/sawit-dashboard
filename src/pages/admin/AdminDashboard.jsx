import React, { useEffect, useRef, useState } from 'react'
import { CalendarDays, CheckCircle2, Lock, Plus, Unlock, Wallet, X, ShieldCheck } from 'lucide-react'
import { useAuth } from '../../context/AuthContext'
import { useData } from '../../context/DataContext'
import { addDays, formatRupiah, formatShortDate, todayKey, toDateKey } from '../../lib/dateUtils'
import Modal from '../../components/Modal'
import DashboardScene from '../../components/DashboardScene'
import { Link } from 'react-router-dom'
import { reportedPurchaseTotal, reportedPurchasePrice } from '../../lib/purchaseCalculations'

const parseAmount = (value) => Number(String(value || '').replaceAll('.', '').replace(',', '.')) || 0
const formatNumericInput = (value) => {
  const raw = String(value).replace(/[^0-9,]/g, '')
  const [whole, decimal] = raw.split(',')
  const formatted = (whole || '').replace(/^0+(?=\d)/, '').replace(/\B(?=(\d{3})+(?!\d))/g, '.')
  return decimal === undefined ? formatted : `${formatted},${decimal}`
}

export default function AdminDashboard() {
  const { currentUser, admins = [] } = useAuth()
  const { lockDay, addTopup, addCashOpeningNote, cashOpeningNotes, requestCashInitialEdit, cancellationRequests, requestCashUnlock, cashUnlockRequests, getCashSummary, DEFAULT_INITIAL_CASH, cloudReady, transactions = [], dailyCash = [], supplierMap = {} } = useData()
  const date = todayKey()
  const summary = getCashSummary(date)
  const previousDate = toDateKey(addDays(new Date(`${date}T12:00:00`), -1))
  const previousSummary = getCashSummary(previousDate)
  const openingRecorded = cashOpeningNotes.filter((item) => item.date === date).reduce((total, item) => total + (item.direction === 'in' ? 1 : -1) * Number(item.amount || 0), 0)
  const openingDifference = summary.exists && previousSummary.exists ? summary.initialAmount - previousSummary.remaining - openingRecorded : null
  const todayOpeningNotes = cashOpeningNotes.filter((item) => item.date === date)
  const todayTransactions = transactions.filter((item) => item.date === date && item.status !== 'voided')
  const todayNetKg = todayTransactions.reduce((sum, item) => sum + Number(item.netKg ?? item.weightKg ?? 0), 0)
  const todayGrossTotal = todayTransactions.reduce((sum, item) => sum + reportedPurchaseTotal(item, supplierMap, item.kind || 'buah'), 0)
  const latestTransactions = [...todayTransactions].sort((a, b) => String(b.time || '').localeCompare(String(a.time || '')) || String(b.createdAt || '').localeCompare(String(a.createdAt || ''))).slice(0, 10)
  const closure = dailyCash.find((item) => item.date === date && item.status === 'locked')
  const closerName = admins.find((item) => item.id === closure?.closedBy)?.name || (closure?.closedBy === currentUser?.id ? currentUser?.name : '') || 'Tidak dicatat'
  const isLocked = summary.status === 'locked'
  const [showInitialCash, setShowInitialCash] = useState(false)
  const [showCashEdit, setShowCashEdit] = useState(false)
  const [showCloseCash, setShowCloseCash] = useState(false)
  const [countedCashInput, setCountedCashInput] = useState('')
  const [closeCashError, setCloseCashError] = useState('')
  const [cashEditForm, setCashEditForm] = useState({ amount: '', reason: '' })
  const [cashEditError, setCashEditError] = useState('')
  const [showTopup, setShowTopup] = useState(false)
  const [savingTopup, setSavingTopup] = useState(false)
  const savingTopupRef = useRef(false)
  const topupRequestId = useRef('')
  const [showUnlockRequest, setShowUnlockRequest] = useState(false)
  const [showLowCash, setShowLowCash] = useState(true)
  const [initialCashInput, setInitialCashInput] = useState(() => formatNumericInput(DEFAULT_INITIAL_CASH))
  const [initialCashReason, setInitialCashReason] = useState('')
  const [initialCashError, setInitialCashError] = useState('')
  const [topupForm, setTopupForm] = useState({ amount: '', source: '', note: '' })
  const [showOpeningNote, setShowOpeningNote] = useState(false)
  const [openingNoteForm, setOpeningNoteForm] = useState({ direction: 'in', amount: '', source: '', note: '' })
  const [openingNoteError, setOpeningNoteError] = useState('')
  const [topupError, setTopupError] = useState('')
  const [unlockReason, setUnlockReason] = useState('')
  const [unlockError, setUnlockError] = useState('')
  const hasPendingUnlock = cashUnlockRequests.some((request) => request.date === date && request.status === 'pending')
  const latestUnlockRequest = cashUnlockRequests.filter((request) => request.date === date).sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)))[0]
  const pendingCashEdit = cancellationRequests.some((request) => request.kind === 'cashInitialEdit' && request.date === date && request.status === 'pending')
  const hasCashInitialRequest = cancellationRequests.some((request) => request.kind === 'cashInitialEdit' && request.date === date)

  useEffect(() => {
    if (!cloudReady || summary.exists || hasCashInitialRequest || !currentUser?.id) return
    const promptKey = `kebunkas_initial_cash_prompt_${currentUser.id}_${date}`
    if (window.localStorage.getItem(promptKey) === 'shown') return
    window.localStorage.setItem(promptKey, 'shown')
    setShowInitialCash(true)
  }, [cloudReady, summary.exists, hasCashInitialRequest, currentUser?.id, date])

  function handleSaveInitialCash(event) {
    event.preventDefault()
    const result = requestCashInitialEdit({ date, amount: parseAmount(initialCashInput), reason: initialCashReason, requestedBy: currentUser.id })
    if (!result.ok) return setInitialCashError(result.message)
    setShowInitialCash(false)
    setInitialCashReason('')
    setInitialCashError('')
  }

  function openCashEdit() {
    setCashEditForm({ amount: formatNumericInput(summary.initialAmount), reason: '' })
    setCashEditError('')
    setShowCashEdit(true)
  }

  function handleRequestCashEdit(event) {
    event.preventDefault()
    const result = requestCashInitialEdit({ date, amount: parseAmount(cashEditForm.amount), reason: cashEditForm.reason, requestedBy: currentUser.id })
    if (!result.ok) return setCashEditError(result.message)
    setShowCashEdit(false)
  }

  function openOpeningNote() {
    if (openingDifference === null || openingDifference === 0) return
    setOpeningNoteForm({ direction: openingDifference > 0 ? 'in' : 'out', amount: formatNumericInput(String(Math.abs(openingDifference))), source: '', note: '' })
    setOpeningNoteError('')
    setShowOpeningNote(true)
  }

  function saveOpeningNote(event) {
    event.preventDefault()
    const result = addCashOpeningNote({ date, direction: openingNoteForm.direction, amount: parseAmount(openingNoteForm.amount), source: openingNoteForm.source, note: openingNoteForm.note, actorId: currentUser.id })
    if (!result.ok) return setOpeningNoteError(result.message)
    setShowOpeningNote(false)
    setOpeningNoteError('')
  }

  function openCloseCash() {
    setCountedCashInput(formatNumericInput(String(Math.max(0, summary.remaining))))
    setCloseCashError('')
    setShowCloseCash(true)
  }

  function handleCloseCash(event) {
    event.preventDefault()
    const result = lockDay(date, currentUser.id, parseAmount(countedCashInput))
    if (!result?.ok) return setCloseCashError(result?.message || 'Kas gagal ditutup.')
    setShowCloseCash(false)
    setCloseCashError('')
  }

  async function handleAddTopup(event) {
    event.preventDefault()
    if (savingTopupRef.current) return
    setTopupError('')
    if (parseAmount(topupForm.amount) <= 0) return setTopupError('Jumlah top-up harus lebih dari 0.')
    if (!topupRequestId.current) topupRequestId.current = `tu-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`
    const now = new Date()
    savingTopupRef.current = true
    setSavingTopup(true)
    let result
    try {
      result = await addTopup({ id: topupRequestId.current, date, time: `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`, amount: parseAmount(topupForm.amount), source: topupForm.source, note: topupForm.note, adminId: currentUser.id })
    } catch (error) {
      result = { ok: false, message: `Top-up belum dapat dikonfirmasi: ${error?.message || 'koneksi terputus'}. Tekan simpan lagi; catatan akan diperiksa dulu agar tidak tercatat dua kali.` }
    } finally {
      savingTopupRef.current = false
      setSavingTopup(false)
    }
    if (!result.ok) return setTopupError(result.message)
    topupRequestId.current = ''
    setTopupForm({ amount: '', source: '', note: '' })
    setTopupError('')
    setShowTopup(false)
  }

  function handleUnlockRequest(event) {
    event.preventDefault()
    if (!unlockReason.trim()) return setUnlockError('Alasan buka kas wajib diisi.')
    const result = requestCashUnlock({ date, reason: unlockReason, requestedBy: currentUser.id })
    if (!result.ok) return setUnlockError(result.message)
    setShowUnlockRequest(false)
    setUnlockReason('')
    setUnlockError('')
  }

  return <div className="mx-auto max-w-5xl px-4 py-6 md:px-8 md:py-9">
    <section className="dashboard-hero relative mb-6 overflow-hidden rounded-[1.75rem] bg-plantation-950 px-5 py-4 text-white shadow-soft sm:px-8 sm:py-5">
      <DashboardScene />
      <div className="relative z-10 flex flex-wrap items-end justify-between gap-4">
        <div>
          <span className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3 py-1.5 text-xs text-white/80"><CalendarDays size={14} className="text-gold-300" />{formatShortDate(date)}</span>
          <p className="mt-3 text-xs font-semibold uppercase tracking-[.2em] text-gold-300">Ruang operasional admin</p>
          <h1 className="mt-2 font-display text-3xl text-white sm:text-4xl">Kas hari ini</h1>
          <p className="mt-2 text-sm text-white/65">Selamat bertugas, {currentUser.name}. Kelola saldo dan penutupan kas harian.</p>
        </div>
        <div className="relative flex flex-wrap items-center gap-3">
          <div className="min-w-40 rounded-xl border border-white/15 bg-white/[0.08] px-4 py-3 backdrop-blur-sm"><p className="text-xs text-white/75">Status kas</p><p className="mt-1 flex items-center gap-2 text-sm font-semibold text-white">{isLocked ? <CheckCircle2 size={16} className="text-emerald-300" /> : <span className="h-2 w-2 rounded-full bg-gold-300 shadow-[0_0_10px_rgba(252,211,77,.8)]" />}{isLocked ? 'Sudah ditutup' : summary.exists ? 'Kas aktif' : 'Belum diatur'}</p></div>
          {summary.exists && <button disabled={isLocked && hasPendingUnlock} onClick={() => (isLocked ? setShowUnlockRequest(true) : openCloseCash())} className={isLocked ? 'inline-flex min-h-11 items-center gap-2 rounded-xl border border-white/20 bg-white/10 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-white/15 disabled:opacity-50' : 'inline-flex min-h-11 items-center gap-2 rounded-xl bg-gold-400 px-4 py-2.5 text-sm font-semibold text-plantation-950 shadow-sm transition hover:-translate-y-0.5 hover:bg-gold-300'}>{isLocked ? <Unlock size={16} /> : <Lock size={16} />}{isLocked ? (hasPendingUnlock ? 'Menunggu owner' : 'Ajukan buka kas') : 'Tutup kas harian'}</button>}
        </div>
      </div>
    </section>
    {isLocked && <div className="mb-6 rounded-md border border-gold-500/30 bg-gold-400/10 px-4 py-3 text-sm text-plantation-900">Kas hari ini sudah ditutup. Transaksi baru dan penghapusan transaksi tidak tersedia sampai kas dibuka kembali.</div>}
    {latestUnlockRequest && <div className={`mb-6 rounded-xl border px-4 py-3 text-sm ${latestUnlockRequest.status === 'pending' ? 'border-gold-500/30 bg-gold-400/10 text-plantation-900' : latestUnlockRequest.status === 'approved' ? 'border-plantation-700/20 bg-plantation-700/5 text-plantation-900' : 'border-red-200 bg-red-50 text-red-800'}`}><strong>Permintaan buka kas: {latestUnlockRequest.status === 'pending' ? 'Menunggu' : latestUnlockRequest.status === 'approved' ? 'Disetujui' : 'Ditolak'}</strong><span className="ml-2">Alasan: {latestUnlockRequest.reason || 'Tidak dicatat'}</span>{latestUnlockRequest.decisionReason && <span className="ml-2">· Catatan owner: {latestUnlockRequest.decisionReason}</span>}</div>}
    {isLocked && closure && <section className="mb-6 grid gap-3 rounded-xl border border-plantation-900/10 bg-white p-4 sm:grid-cols-2 lg:grid-cols-4"><div><p className="text-xs text-ink-500">Waktu ditutup</p><p className="mt-1 text-sm font-semibold text-plantation-950">{closure.closedAt ? new Date(closure.closedAt).toLocaleString('id-ID') : 'Tidak dicatat'}</p></div><div><p className="text-xs text-ink-500">Ditutup oleh</p><p className="mt-1 text-sm font-semibold text-plantation-950">{closerName}</p></div><div><p className="text-xs text-ink-500">Uang fisik</p><p className="mt-1 text-sm font-semibold text-plantation-950">{closure.countedCash == null ? 'Tidak dicatat' : formatRupiah(closure.countedCash)}</p></div><div><p className="text-xs text-ink-500">Selisih</p><p className={`mt-1 text-sm font-semibold ${Number(closure.cashDifference) < 0 ? 'text-red-700' : 'text-plantation-950'}`}>{closure.cashDifference == null ? 'Tidak dicatat' : `${Number(closure.cashDifference) < 0 ? '−' : Number(closure.cashDifference) > 0 ? '+' : ''}${formatRupiah(Math.abs(Number(closure.cashDifference)))}`}</p></div></section>}
    <section className="card mb-6 p-4 sm:p-5"><div className="mb-4 flex flex-wrap items-end justify-between gap-3"><div><h2 className="font-display text-lg text-plantation-950">Ringkasan pembelian hari ini</h2><p className="mt-1 text-xs text-ink-500">Transaksi aktif tanggal {formatShortDate(date)}</p></div><Link to="/admin/pembelian/brondolan" className="btn-ghost !min-h-9 !px-3 !py-2 text-xs">Buka Riwayat Pembelian</Link></div><div className="grid grid-cols-2 gap-3 lg:grid-cols-3"><CashStat label="Berat bersih" value={`${todayNetKg.toLocaleString('id-ID')} kg`} loading={!cloudReady} /><CashStat label="Jumlah transaksi" value={todayTransactions.length.toLocaleString('id-ID')} loading={!cloudReady} /><CashStat label="Rata-rata harga/kg" value={todayNetKg ? formatRupiah(Math.round(todayGrossTotal / todayNetKg)) : formatRupiah(0)} loading={!cloudReady} /></div><div className="mt-5"><h3 className="mb-2 text-sm font-semibold text-ink-800">Maksimal 10 transaksi terakhir</h3>{latestTransactions.length ? <div className="divide-y divide-ink-900/10">{latestTransactions.map((item) => <article key={item.id} className="grid gap-1 py-3 text-sm sm:grid-cols-[4rem_1fr_auto] sm:items-center"><span className="text-xs text-ink-500">{item.time || 'Tidak dicatat'}</span><div className="min-w-0"><p className="truncate font-medium text-ink-800">{item.name || supplierMap[item.supplierId]?.name || 'Tidak dicatat'}</p><p className="text-xs text-ink-500">{Number(item.netKg ?? item.weightKg ?? 0).toLocaleString('id-ID')} kg · {formatRupiah(reportedPurchasePrice(item, supplierMap, item.kind || 'buah'))}/kg · {item.paymentMethod === 'transfer' ? 'Transfer' : item.paymentMethod === 'personal' ? 'Talangan pribadi' : item.paymentMethod === 'cash' ? 'Kas Kebun' : 'Tidak dicatat'}</p></div><strong className="text-plantation-900">{formatRupiah(reportedPurchaseTotal(item, supplierMap, item.kind || 'buah'))}</strong></article>)}</div> : <p className="rounded-lg bg-paper-100 px-4 py-7 text-center text-sm text-ink-500">Belum ada transaksi hari ini.</p>}</div></section>
    {!summary.exists && pendingCashEdit && <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-md border border-gold-500/30 bg-gold-400/10 px-4 py-3 text-sm text-plantation-900"><span>Pengajuan kas awal sebelumnya masih tercatat menunggu. Jika belum diproses, admin bisa mengirim pengajuan baru.</span><button type="button" className="btn-ghost !px-3 !py-2 text-xs" onClick={() => setShowInitialCash(true)}>Ajukan ulang kas awal</button></div>}
    <section className="cash-summary card p-5">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-5"><div className="flex items-center gap-3 text-plantation-900"><span className="cash-summary-icon"><Wallet size={17} /></span><div><h2 className="text-sm font-medium text-ink-700">Ringkasan dana operasional</h2><p className="text-xs text-ink-500 mt-0.5">Pembelian via kas dan pinjaman mengurangi saldo; modal stok batu dihitung terpisah.</p></div></div>{!isLocked && <div className="flex flex-wrap gap-2">{summary.exists ? <><button type="button" className="btn-ghost !py-1.5 !px-3 text-xs" onClick={openCashEdit}><Wallet size={14} />{pendingCashEdit ? 'Ajukan ulang kas awal' : 'Ajukan ubah kas awal'}</button><button className="btn-gold !py-1.5 !px-3 text-xs" onClick={() => setShowTopup(true)}><Plus size={14} /> Tambah kas</button></> : pendingCashEdit ? <button type="button" className="btn-primary !py-1.5 !px-3 text-xs" onClick={() => setShowInitialCash(true)}><ShieldCheck size={14} /> Ajukan ulang kas awal</button> : <button type="button" className="btn-primary !py-1.5 !px-3 text-xs" onClick={() => setShowInitialCash(true)}><ShieldCheck size={14} /> Ajukan kas awal</button>}</div>}</div>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5"><CashStat label="Kas awal" value={formatRupiah(summary.initialAmount)} loading={!cloudReady} /><CashStat label="Kas masuk" value={formatRupiah(summary.totalTopup + (summary.totalLoanRepayments || 0))} loading={!cloudReady} /><CashStat label="Pembelian via kas" value={formatRupiah(summary.totalPurchaseUsed)} loading={!cloudReady} /><CashStat label="Kas keluar" value={formatRupiah(summary.totalLoans)} loading={!cloudReady} /><CashStat label="Sisa kas" value={formatRupiah(summary.remaining)} loading={!cloudReady} highlight tone={summary.remaining < 0 ? 'text-red-700' : 'text-gold-700'} /></div>
      {openingDifference !== null && openingDifference !== 0 && <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-gold-500/25 bg-gold-400/10 px-4 py-3"><div><p className="text-sm font-medium text-plantation-900">Pengisian/penarikan belum dicatat</p><p className="mt-0.5 text-xs text-ink-600">Sisa kas {formatShortDate(previousDate)} dibanding kas awal hari ini: {openingDifference > 0 ? '+' : '−'}{formatRupiah(Math.abs(openingDifference))}. Catatan ini tidak mengubah saldo kas.</p></div><button type="button" className="btn-ghost !px-3 !py-2 text-xs" onClick={openOpeningNote}>Catat nominal, sumber, dan catatan</button></div>}
      {todayOpeningNotes.length > 0 && <div className="mt-3 space-y-1.5">{todayOpeningNotes.map((item) => <div key={item.id} className="flex flex-wrap justify-between gap-3 rounded-lg bg-paper-50 px-3 py-2 text-xs text-ink-600"><span>{item.direction === 'in' ? 'Pengisian' : 'Penarikan'} · {item.source}{item.note ? ` · ${item.note}` : ''}</span><b>{item.direction === 'in' ? '+' : '−'}{formatRupiah(item.amount)}</b></div>)}</div>}
      {showLowCash && summary.remaining < 1_000_000 && <div className="low-cash-alert mt-4" role="alert"><div><p className="font-medium">Sisa kas hampir habis</p><p className="text-xs mt-0.5">Sisa kas di bawah Rp1.000.000. Tambahkan kas agar transaksi tetap lancar.</p></div><button type="button" onClick={() => setShowLowCash(false)} className="low-cash-close" aria-label="Tutup pemberitahuan"><X size={16} /></button></div>}
      {summary.topups.length > 0 && <div className="mt-4 pt-4 border-t border-ink-900/8 space-y-1.5">{summary.topups.map((topup) => <div key={topup.id} className="flex justify-between gap-4 text-xs text-ink-500"><span>{topup.time} — top-up{topup.source ? ` dari ${topup.source}` : ''}{topup.note ? ` (${topup.note})` : ''}</span><span className="shrink-0 text-ink-700 font-medium">+{formatRupiah(topup.amount)}</span></div>)}</div>}
      {summary.loans.length > 0 && <div className="mt-4 space-y-2 border-t border-ink-900/8 pt-4"><div className="flex items-center justify-between gap-3"><h3 className="text-sm font-semibold text-ink-800">Rincian kas keluar hari ini</h3><div className="mt-2 flex flex-wrap gap-2">{Object.entries(summary.cashOutByCategory || {}).map(([category, amount]) => <span key={category} className="rounded-full bg-paper-100 px-2.5 py-1 text-xs text-ink-600">{category}: <b>{formatRupiah(amount)}</b></span>)}</div><span className="rounded-full bg-gold-400/15 px-2.5 py-1 text-xs font-medium text-gold-700">{summary.loans.length} catatan</span></div>{summary.loans.map((loan) => <div key={loan.id} className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1 rounded-lg border border-plantation-900/8 bg-paper-50/70 px-3 py-2.5"><div className="min-w-0"><p className="text-sm font-medium text-ink-800">{loan.category || 'Pinjaman'} · {loan.name || 'Kas keluar'}{loan.reason ? <span className="font-normal text-ink-500"> · {loan.reason}</span> : null}</p><p className="mt-0.5 text-xs text-ink-500">{loan.createdAt ? new Date(loan.createdAt).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }) : 'Waktu tidak tersedia'}</p></div><span className="shrink-0 text-sm font-semibold text-plantation-900">−{formatRupiah(loan.amount)}</span></div>)}</div>}
    </section>
    <Modal open={showInitialCash} onClose={() => setShowInitialCash(false)} title="Ajukan kas awal ke owner"><form onSubmit={handleSaveInitialCash} className="space-y-4"><p className="text-sm text-ink-600">Kas awal belum diatur. Pengajuan ini akan menunggu persetujuan owner sebelum saldo dipakai.</p><div><label className="label" htmlFor="initial-cash-amount">Jumlah kas awal (Rp)</label><input id="initial-cash-amount" type="text" inputMode="numeric" className="input" value={initialCashInput} onChange={(event) => setInitialCashInput(formatNumericInput(event.target.value))} autoFocus required /></div><div><label className="label" htmlFor="initial-cash-reason">Alasan / keterangan</label><textarea id="initial-cash-reason" className="input min-h-24" value={initialCashReason} onChange={(event) => { setInitialCashReason(event.target.value); setInitialCashError('') }} placeholder="Contoh: kas awal operasional hari ini" required /></div>{initialCashError && <p role="alert" className="text-sm text-red-700">{initialCashError}</p>}<button type="submit" className="btn-primary w-full"><ShieldCheck size={16} /> Kirim ke owner</button></form></Modal>
    <Modal open={showCashEdit} onClose={() => setShowCashEdit(false)} title="Ajukan perubahan kas awal"><form onSubmit={handleRequestCashEdit} className="space-y-4"><p className="text-sm text-ink-600">Nilai kas awal tidak langsung berubah. Owner perlu menyetujui permintaan ini terlebih dahulu.</p><div><label className="label" htmlFor="cash-edit-amount">Kas awal baru (Rp)</label><input id="cash-edit-amount" type="text" inputMode="numeric" className="input" value={cashEditForm.amount} onChange={(event) => setCashEditForm({ ...cashEditForm, amount: formatNumericInput(event.target.value) })} autoFocus required /><p className="mt-1 text-xs text-ink-500">Saat ini: {formatRupiah(summary.initialAmount)}</p></div><div><label className="label" htmlFor="cash-edit-reason">Alasan perubahan</label><textarea id="cash-edit-reason" className="input min-h-24" value={cashEditForm.reason} onChange={(event) => { setCashEditForm({ ...cashEditForm, reason: event.target.value }); setCashEditError('') }} placeholder="Contoh: koreksi jumlah kas awal" required /></div>{cashEditError && <p role="alert" className="text-sm text-red-700">{cashEditError}</p>}<div className="flex justify-end gap-3"><button type="button" className="btn-ghost" onClick={() => setShowCashEdit(false)}>Batal</button><button type="submit" className="btn-primary"><ShieldCheck size={16} /> Kirim ke owner</button></div></form></Modal>
    <Modal open={showTopup} onClose={() => { if (savingTopupRef.current) return; setShowTopup(false); setTopupError('') }} title="Tambah kas (top-up)"><form onSubmit={handleAddTopup} className="space-y-4"><div><label className="label" htmlFor="topup-amount">Jumlah tambahan (Rp) *</label><input id="topup-amount" type="text" inputMode="numeric" className="input" value={topupForm.amount} onChange={(event) => { setTopupForm({ ...topupForm, amount: formatNumericInput(event.target.value) }); setTopupError('') }} placeholder="mis. 20.000.000" autoFocus required /><p className="mt-2 text-xs text-plantation-700">Jumlah tambahan: <b>{formatRupiah(parseAmount(topupForm.amount))}</b></p></div><div><label className="label">Sumber dana (opsional)</label><input className="input" value={topupForm.source} onChange={(event) => setTopupForm({ ...topupForm, source: event.target.value })} placeholder="mis. transfer dari owner" /></div><div><label className="label">Catatan (opsional)</label><input className="input" value={topupForm.note} onChange={(event) => setTopupForm({ ...topupForm, note: event.target.value })} placeholder="mis. kas awal habis jam 14.00" /></div>{topupError && <p role="alert" className="text-sm text-red-700">{topupError}</p>}<button type="submit" disabled={savingTopup} className="btn-gold w-full disabled:cursor-wait disabled:opacity-60">{savingTopup ? 'Menyimpan ke cloud…' : 'Tambahkan ke kas'}</button></form></Modal>
    <Modal open={showOpeningNote} onClose={() => setShowOpeningNote(false)} title="Catat rekonsiliasi kas awal"><form onSubmit={saveOpeningNote} className="space-y-4"><p className="text-sm text-ink-600">Catatan pengisian atau penarikan ini hanya menjelaskan selisih kas awal. Catatan tidak mengubah saldo atau transaksi lama.</p><div><label className="label" htmlFor="opening-note-direction">Jenis</label><select id="opening-note-direction" className="input" value={openingNoteForm.direction} onChange={(event) => setOpeningNoteForm({ ...openingNoteForm, direction: event.target.value })}><option value="in">Pengisian kas</option><option value="out">Penarikan kas</option></select></div><div><label className="label" htmlFor="opening-note-amount">Nominal (Rp)</label><input id="opening-note-amount" className="input" inputMode="numeric" value={openingNoteForm.amount} onChange={(event) => setOpeningNoteForm({ ...openingNoteForm, amount: formatNumericInput(event.target.value) })} required /></div><div><label className="label" htmlFor="opening-note-source">Sumber</label><input id="opening-note-source" className="input" value={openingNoteForm.source} onChange={(event) => setOpeningNoteForm({ ...openingNoteForm, source: event.target.value })} placeholder="Contoh: transfer owner" required /></div><div><label className="label" htmlFor="opening-note-detail">Catatan</label><textarea id="opening-note-detail" className="input min-h-20" value={openingNoteForm.note} onChange={(event) => setOpeningNoteForm({ ...openingNoteForm, note: event.target.value })} placeholder="Keterangan tambahan (opsional)" /></div>{openingNoteError && <p role="alert" className="text-sm text-red-700">{openingNoteError}</p>}<div className="flex justify-end gap-3"><button type="button" className="btn-ghost" onClick={() => setShowOpeningNote(false)}>Batal</button><button type="submit" className="btn-primary">Simpan catatan</button></div></form></Modal>
    <Modal open={showCloseCash} onClose={() => setShowCloseCash(false)} title="Tutup kas hari ini">
      <form onSubmit={handleCloseCash} className="space-y-4">
        <p className="text-sm leading-relaxed text-ink-600">Hitung uang tunai yang tersisa, lalu masukkan jumlah fisiknya. Owner akan melihat angka sistem dan selisihnya di ringkasan laporan brondolan.</p>
        <div className="grid grid-cols-2 gap-3 rounded-xl border border-plantation-900/10 bg-plantation-50/70 p-4">
          <div><p className="text-xs text-ink-500">Sisa menurut sistem</p><p className="mt-1 font-display text-lg text-plantation-900">{formatRupiah(summary.remaining)}</p></div>
          <div><p className="text-xs text-ink-500">Hitungan fisik</p><p className="mt-1 font-display text-lg text-plantation-900">{formatRupiah(parseAmount(countedCashInput))}</p></div>
          <div className="col-span-2 border-t border-plantation-900/10 pt-3"><p className="text-xs text-ink-500">Selisih kas</p><p className={`mt-1 font-semibold ${parseAmount(countedCashInput) - summary.remaining < 0 ? 'text-red-700' : 'text-plantation-800'}`}>{parseAmount(countedCashInput) - summary.remaining > 0 ? '+' : ''}{formatRupiah(parseAmount(countedCashInput) - summary.remaining)}</p></div>
        </div>
        <div><label className="label" htmlFor="counted-cash">Uang kas fisik tersisa (Rp)</label><input id="counted-cash" inputMode="numeric" className="input" value={countedCashInput} onChange={(event) => { setCountedCashInput(formatNumericInput(event.target.value)); setCloseCashError('') }} autoFocus required /></div>
        {closeCashError && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{closeCashError}</p>}
        <div className="flex justify-end gap-3"><button type="button" className="btn-ghost" onClick={() => setShowCloseCash(false)}>Batal</button><button type="submit" className="btn-primary"><Lock size={16} /> Simpan &amp; tutup kas</button></div>
      </form>
    </Modal>
    <Modal open={showUnlockRequest} onClose={() => { setShowUnlockRequest(false); setUnlockError('') }} title="Ajukan buka kas"><form onSubmit={handleUnlockRequest} className="space-y-4"><p className="text-sm text-ink-700">Kas hanya dapat dibuka kembali setelah owner menyetujui permintaan ini.</p><div><label className="label" htmlFor="unlock-reason">Alasan buka kas</label><textarea id="unlock-reason" className="input min-h-24" value={unlockReason} onChange={(event) => { setUnlockReason(event.target.value); setUnlockError('') }} placeholder="Contoh: ada transaksi yang belum tercatat" autoFocus /></div>{unlockError && <p className="text-sm text-red-700">{unlockError}</p>}<button type="submit" className="btn-primary w-full"><Unlock size={16} /> Kirim permintaan</button></form></Modal>
  </div>
}

function CashStat({ label, value, highlight, tone = '', loading = false }) { return <div className={`cash-stat min-w-0 rounded-xl border shadow-sm ${highlight ? 'border-gold-500/30 bg-gold-400/10' : 'border-plantation-900/10 bg-white'}`}><p className="text-xs font-medium text-ink-500">{label}</p>{loading ? <span className="mt-2 block h-6 w-4/5 animate-pulse rounded bg-plantation-900/10" aria-label="Memuat angka" /> : <p className={`mt-1 min-w-0 font-display leading-tight [overflow-wrap:anywhere] ${highlight ? 'text-[clamp(0.78rem,1.5vw,1.25rem)]' : 'text-[clamp(0.78rem,1.4vw,1.1rem)]'} whitespace-nowrap tracking-tight ${tone}`}>{value}</p>}</div> }
