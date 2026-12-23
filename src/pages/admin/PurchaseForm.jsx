import React, { useEffect, useState } from 'react'
import { CalendarDays, CheckCircle2, CircleAlert, Clock3, Plus, Wallet, HandCoins, FileX2, Lock } from 'lucide-react'
import { useAuth } from '../../context/AuthContext'
import { useData } from '../../context/DataContext'
import { formatRupiah, formatShortDate, todayKey } from '../../lib/dateUtils'
import { useLocation } from 'react-router-dom'
import Modal from '../../components/Modal'
import TablePagination from '../../components/TablePagination'
import { calculateBrondolanNetKg, deductionPercentLabel, newPurchaseAdjustment, reportedPurchasePrice, reportedPurchaseTotal } from '../../lib/purchaseCalculations'
import { numberToInput } from '../../lib/kgUtils'
import { CASH_OUT_CATEGORIES } from '../../lib/cashOut'

const CVS = ['Sinar Mandiri', 'Jaya Agung']
const TABLE_PAGE_SIZE = 21
const parseAmount = (value) => Number(String(value || '').replaceAll('.', '').replace(',', '.')) || 0
const parsePercent = (value) => { const parsed = Number(String(value ?? '').trim().replace(',', '.')); return Number.isFinite(parsed) ? parsed : NaN }
const autoNetKg = (gross, percent) => calculateBrondolanNetKg(parseAmount(gross), percent)
const formatNumericInput = (value) => String(value).replace(/[^0-9,]/g, '').replace(/^0+(?=\d)/, '').replace(/\B(?=(\d{3})+(?!\d))/g, '.')

export default function PurchaseForm() {
  const { pathname } = useLocation()
  const kind = pathname.endsWith('/brondolan') ? 'brondolan' : 'buah'
  const { currentUser } = useAuth()
  const { addTransaction, transactions, suppliers, getCashSummary, requestCashUnlock, cashUnlockRequests, requestCashInitialEdit, cancellationRequests, addCashLoan, requestCashLoanDeletion, lockDay } = useData()
  const dateStorageKey = `kebunkas_admin_purchase_date_${currentUser?.id || 'admin'}_${kind}`
  const [dailyPage, setDailyPage] = useState(1)
  const [date, setDate] = useState(() => {
    const savedDate = window.localStorage.getItem(dateStorageKey)
    return /^\d{4}-\d{2}-\d{2}$/.test(savedDate || '') && savedDate <= todayKey() ? savedDate : todayKey()
  })
  const summary = getCashSummary(date)
  const isLocked = summary.status === 'locked'
  const isBackdated = date < todayKey()
  const pendingUnlock = cashUnlockRequests.some((request) => request.date === date && request.status === 'pending')
  const pendingCashSetup = cancellationRequests.some((request) => request.kind === 'cashInitialEdit' && request.date === date && request.status === 'pending')
  const supplierMap = Object.fromEntries(suppliers.map((supplier) => [supplier.id, supplier]))
  const latestPrice = transactions.filter((item) => (item.kind || 'buah') === kind && Number(item.pricePerKg) > 0 && item.status !== 'voided').sort((a, b) => String(a.date).localeCompare(String(b.date)) || String(a.time || '').localeCompare(String(b.time || ''))).slice(-1)[0]?.pricePerKg
  const [form, setForm] = useState({ name: '', supplierId: '', cv: CVS[0], paymentStatus: 'paid', paymentMethod: 'cash', grossKg: '', deductionPercent: '0', netKg: '', pricePerKg: latestPrice ? numberToInput(Number(latestPrice)) : '', priceAdjustmentPerKg: null, note: '' })
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [showUnlockRequest, setShowUnlockRequest] = useState(false)
  const [showCashSetupRequest, setShowCashSetupRequest] = useState(false)
  const [cashSetupForm, setCashSetupForm] = useState({ amount: '', reason: '' })
  const [cashSetupError, setCashSetupError] = useState('')
  const [unlockReason, setUnlockReason] = useState('')
  const [unlockError, setUnlockError] = useState('')
  const [showCloseCash, setShowCloseCash] = useState(false)
  const [countedCashInput, setCountedCashInput] = useState('')
  const [closeCashError, setCloseCashError] = useState('')
  const [showLoan, setShowLoan] = useState(false)
  const [loanForm, setLoanForm] = useState({ type: 'loan', category: 'Pinjaman', name: '', supplierId: '', priceAdjustmentPerKg: null, amount: '', reason: '', relatedDate: '', cv: CVS[0], grossKg: '', netKg: '', pricePerKg: '', note: '' })
  const [loanError, setLoanError] = useState('')
  const [loanSuccess, setLoanSuccess] = useState('')
  const [loanDeleteTarget, setLoanDeleteTarget] = useState(null)
  const [loanDeleteReason, setLoanDeleteReason] = useState('')
  const [loanDeleteError, setLoanDeleteError] = useState('')
  const formAdjustment = kind === 'brondolan' ? newPurchaseAdjustment(form.name, form.priceAdjustmentPerKg) : null
  const loanAdjustment = kind === 'brondolan' ? newPurchaseAdjustment(loanForm.name, loanForm.priceAdjustmentPerKg) : null
  const total = Math.round(parseAmount(form.netKg) * reportedPurchasePrice({ ...form, priceAdjustmentPerKg: formAdjustment, pricePerKg: parseAmount(form.pricePerKg) }, supplierMap, kind))
  const loanPurchaseTotal = Math.round(parseAmount(loanForm.netKg) * reportedPurchasePrice({ ...loanForm, priceAdjustmentPerKg: loanAdjustment, pricePerKg: parseAmount(loanForm.pricePerKg) }, supplierMap, kind))
  const dailyRows = transactions.filter((item) => item.date === date && (item.kind || 'buah') === kind && item.status !== 'voided').sort((a, b) => (a.time || '').localeCompare(b.time || ''))
  const externalPayment = ['transfer', 'personal'].includes(form.paymentMethod)
  const loans = summary.loans || []
  const dailyEntries = [
    ...dailyRows.map((item) => ({ type: 'purchase', item, sortAt: new Date(`${date}T${item.time || '00:00'}:00`).getTime() })),
    ...loans.map((item) => ({ type: 'loan', item, sortAt: new Date(item.createdAt).getTime() })),
  ].sort((a, b) => a.sortAt - b.sortAt)
  const dailyPageCount = Math.max(1, Math.ceil(dailyEntries.length / TABLE_PAGE_SIZE))
  const visibleDailyEntries = dailyEntries.slice((dailyPage - 1) * TABLE_PAGE_SIZE, dailyPage * TABLE_PAGE_SIZE)

  useEffect(() => {
    if (latestPrice && !form.pricePerKg) setForm((current) => current.pricePerKg ? current : { ...current, pricePerKg: numberToInput(Number(latestPrice)) })
  }, [latestPrice, form.pricePerKg])

  useEffect(() => {
    if (!success) return undefined
    const timer = window.setTimeout(() => setSuccess(''), 4000)
    return () => window.clearTimeout(timer)
  }, [success])

  useEffect(() => {
    window.localStorage.setItem(dateStorageKey, date)
  }, [dateStorageKey, date])

  function savePurchase(event) {
    event.preventDefault()
    setError('')
    if (isLocked) return setError('Kas tanggal ini ditutup. Ajukan buka kas kepada owner terlebih dahulu.')
    if (!form.name.trim()) return setError('Nama penjual wajib diisi.')
    if (parseAmount(form.grossKg) <= 0) return setError('Berat kotor harus lebih dari 0.')
    if (kind === 'brondolan' && (!Number.isFinite(parsePercent(form.deductionPercent)) || parsePercent(form.deductionPercent) < 0 || parsePercent(form.deductionPercent) > 100)) return setError('Potongan harus berada di antara 0 dan 100 persen.')
    if (parseAmount(form.netKg) <= 0) return setError('Berat bersih harus lebih dari 0.')
    if (parseAmount(form.netKg) > parseAmount(form.grossKg)) return setError('Berat bersih tidak boleh lebih besar dari berat kotor.')
    if (parseAmount(form.pricePerKg) <= 0) return setError('Harga per kg harus lebih dari 0.')
    if (!externalPayment && !summary.exists) return setError('Kas awal tanggal ini belum diatur. Ajukan kas awal ke owner terlebih dahulu.')
    if (!externalPayment && total > summary.remaining) return setError(`Sisa kas tidak cukup. Kas tersedia: ${formatRupiah(summary.remaining)}.`)
    const now = new Date()
    addTransaction({ date, time: `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`, kind, name: form.name.trim(), supplierId: form.supplierId || undefined, cv: kind === 'buah' ? form.cv : '', paymentStatus: form.paymentStatus, paymentMethod: form.paymentMethod, grossKg: parseAmount(form.grossKg), ...(kind === 'brondolan' ? { deductionPercent: parsePercent(form.deductionPercent), deductionKg: Math.round(parseAmount(form.grossKg) * parsePercent(form.deductionPercent) / 100), priceAdjustmentPerKg: form.priceAdjustmentPerKg } : {}), netKg: parseAmount(form.netKg), pricePerKg: parseAmount(form.pricePerKg), note: form.note, adminId: currentUser.id })
    setForm({ ...form, name: '', supplierId: '', paymentMethod: 'cash', grossKg: '', deductionPercent: '0', netKg: '', priceAdjustmentPerKg: null, note: '' })
    setSuccess('Pembelian berhasil disimpan.')
  }

  function submitUnlockRequest(event) {
    event.preventDefault()
    if (!unlockReason.trim()) return setUnlockError('Alasan permintaan wajib diisi.')
    const result = requestCashUnlock({ date, reason: unlockReason.trim(), requestedBy: currentUser.id })
    if (!result.ok) return setUnlockError(result.message)
    setShowUnlockRequest(false)
    setUnlockReason('')
    setUnlockError('')
  }

  function openCloseCash() {
    setCountedCashInput(numberToInput(Math.max(0, summary.remaining)))
    setCloseCashError('')
    setShowCloseCash(true)
  }

  function submitCloseCash(event) {
    event.preventDefault()
    const result = lockDay(date, currentUser.id, parseAmount(countedCashInput))
    if (!result?.ok) return setCloseCashError(result?.message || 'Kas gagal ditutup.')
    setShowCloseCash(false)
    setCloseCashError('')
    setSuccess(`Kas ${formatShortDate(date)} berhasil ditutup.`)
  }

  function submitCashSetupRequest(event) {
    event.preventDefault()
    const result = requestCashInitialEdit({ date, amount: parseAmount(cashSetupForm.amount), reason: cashSetupForm.reason, requestedBy: currentUser.id })
    if (!result.ok) return setCashSetupError(result.message)
    setShowCashSetupRequest(false)
    setCashSetupForm({ amount: '', reason: '' })
    setCashSetupError('')
  }

  function submitLoan(event) {
    event.preventDefault()
    setLoanError('')
    const isPurchaseAdvance = loanForm.type === 'purchase'
    const grossKg = parseAmount(loanForm.grossKg)
    const netKg = parseAmount(loanForm.netKg)
    const pricePerKg = parseAmount(loanForm.pricePerKg)
    const amount = isPurchaseAdvance ? loanPurchaseTotal : parseAmount(loanForm.amount)
    if (!loanForm.name.trim()) return setLoanError('Nama wajib diisi.')
    if (!loanForm.relatedDate) return setLoanError('Tanggal kejadian wajib diisi.')
    if (isPurchaseAdvance && getCashSummary(loanForm.relatedDate).status === 'locked') return setLoanError(`Kas tanggal ${formatShortDate(loanForm.relatedDate)} sudah ditutup, jadi pembelian tidak bisa dicatat di tanggal itu. Pilih tanggal tersebut di halaman ini, lalu ajukan buka kas ke owner. Belum ada catatan yang disimpan.`)
    if (isPurchaseAdvance && grossKg <= 0) return setLoanError('Berat kotor harus lebih dari 0.')
    if (isPurchaseAdvance && (netKg <= 0 || netKg > grossKg)) return setLoanError('Berat bersih harus lebih dari 0 dan tidak boleh melebihi berat kotor.')
    if (isPurchaseAdvance && pricePerKg <= 0) return setLoanError('Harga per kg bersih harus lebih dari 0.')
    if (amount <= 0) return setLoanError('Jumlah harus lebih dari 0.')
    if (!loanForm.reason.trim()) return setLoanError('Alasan wajib diisi.')

    const result = addCashLoan({ date, relatedDate: loanForm.relatedDate, category: isPurchaseAdvance ? 'Lainnya' : loanForm.category, name: loanForm.name.trim(), amount, reason: loanForm.reason.trim(), adminId: currentUser.id })
    if (!result.ok) return setLoanError(result.message)

    if (isPurchaseAdvance) {
      const now = new Date()
      addTransaction({ date: loanForm.relatedDate, time: `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`, kind, name: loanForm.name.trim(), supplierId: loanForm.supplierId || undefined, priceAdjustmentPerKg: loanForm.priceAdjustmentPerKg, cv: kind === 'buah' ? loanForm.cv : '', paymentStatus: 'paid', paymentMethod: 'personal', grossKg, netKg, pricePerKg, note: loanForm.note.trim(), adminId: currentUser.id })
    }
    setLoanForm({ type: 'loan', category: 'Pinjaman', name: '', supplierId: '', priceAdjustmentPerKg: null, amount: '', reason: '', relatedDate: date, cv: CVS[0], grossKg: '', netKg: '', pricePerKg: '', note: '' })
    setShowLoan(false)
    setLoanSuccess(isPurchaseAdvance
      ? `Pembelian ${loanForm.name.trim()} tercatat pada ${formatShortDate(loanForm.relatedDate)} sebagai talangan pribadi. Penggantian mengurangi kas ${formatShortDate(date)} saja.`
      : `Pinjaman untuk ${formatShortDate(date)} berhasil dicatat dan mengurangi kas tanggal tersebut.`)
  }

  function submitLoanDeletion(event) {
    event.preventDefault()
    if (!loanDeleteTarget) return
    const result = requestCashLoanDeletion({ cashLoanId: loanDeleteTarget.id, reason: loanDeleteReason, requestedBy: currentUser.id })
    if (!result.ok) return setLoanDeleteError(result.message)
    setLoanDeleteTarget(null)
    setLoanDeleteReason('')
    setLoanDeleteError('')
  }

  return <div className="mx-auto max-w-6xl px-4 py-6 md:px-8 md:py-10">
    <div className="mb-6"><p className="text-xs font-semibold uppercase tracking-[0.16em] text-gold-600">Transaksi · {kind === 'brondolan' ? 'Brondolan' : 'Buah'}</p><h1 className="text-2xl font-display mt-1">Catat Pembelian {kind === 'brondolan' ? 'Brondolan' : 'Buah'}</h1><p className="text-sm text-ink-500 mt-1">Pilih tanggal transaksi, lalu isi data pembelian.</p></div>
    <section className="card mb-5 p-4"><label className="label" htmlFor="purchase-date">Tanggal transaksi</label><div className="flex items-center gap-3"><CalendarDays size={18} className="shrink-0 text-plantation-700" /><input id="purchase-date" type="date" max={todayKey()} className="input" value={date} onChange={(event) => { if (event.target.value) setDate(event.target.value); setDailyPage(1); setError('') }} /></div><div className="mt-2 flex flex-wrap items-center justify-between gap-3"><p className="text-xs text-ink-500">Tanggal yang dipilih: <b>{formatShortDate(date)}</b>. Data akan masuk ke laporan pada tanggal ini.</p>{summary.exists && !isLocked && <button type="button" onClick={openCloseCash} className="btn-ghost !px-3 !py-2 text-xs"><Lock size={14} /> Tutup kas {formatShortDate(date)}</button>}</div></section>
    {isBackdated && <div className="mb-5 rounded-lg border border-gold-500/30 bg-gold-400/10 px-4 py-3 text-sm text-plantation-900"><b>Pencatatan tanggal lampau.</b> Pastikan tanggal dan kas untuk hari tersebut benar sebelum menyimpan.</div>}
    {success && <div role="status" className="mb-5 flex w-full items-center gap-3 rounded-lg border border-plantation-700/25 bg-plantation-700/10 px-4 py-3 text-sm text-plantation-900"><CheckCircle2 size={19} className="shrink-0 text-plantation-700" /><span className="font-medium">{success}</span></div>}
    {loanSuccess && <div role="status" className="mb-5 rounded-lg border border-plantation-700/25 bg-plantation-700/10 px-4 py-3 text-sm text-plantation-900">{loanSuccess}</div>}
    <div className="mb-5 flex items-center gap-3 rounded-lg border border-plantation-900/10 bg-white px-4 py-3 shadow-soft"><span className="cash-summary-icon !h-8 !w-8"><Wallet size={15} /></span><div className="flex-1"><p className="text-xs text-ink-500">Kas tersedia untuk transaksi</p><p className="font-display text-lg text-plantation-900">{formatRupiah(summary.remaining)}</p></div><span className={`rounded-full px-2.5 py-1 text-xs font-medium ${isLocked ? 'bg-gold-400/15 text-gold-600' : 'bg-plantation-700/10 text-plantation-700'}`}>{isLocked ? 'Kas ditutup' : 'Kas terbuka'}</span></div>
    {isLocked && <div className="mb-4 rounded-lg border border-gold-500/30 bg-gold-400/10 p-4 text-sm text-plantation-900"><CircleAlert size={18} className="mr-2 inline -mt-0.5" />Kas tanggal {formatShortDate(date)} sedang ditutup.{pendingUnlock ? <p className="mt-2 font-medium">Permintaan buka kas sudah dikirim dan menunggu persetujuan owner.</p> : <button type="button" onClick={() => { setUnlockReason(''); setUnlockError(''); setShowUnlockRequest(true) }} className="btn-ghost mt-3 !px-3 !py-2 text-xs">Ajukan buka kas tanggal ini</button>}</div>}
    {(!summary.exists && !externalPayment) && <div className="mb-4 rounded-lg border border-gold-500/30 bg-gold-400/10 p-4 text-sm text-plantation-900"><CircleAlert size={18} className="mr-2 inline -mt-0.5" />Kas awal untuk {formatShortDate(date)} belum diatur. {pendingCashSetup ? <p className="mt-2 font-medium">Permintaan kas awal sudah dikirim dan menunggu persetujuan owner.</p> : <button type="button" onClick={() => { setCashSetupForm({ amount: '', reason: '' }); setCashSetupError(''); setShowCashSetupRequest(true) }} className="btn-ghost mt-3 !px-3 !py-2 text-xs">Ajukan kas awal ke owner</button>}</div>}
    <form onSubmit={savePurchase} className="card p-5 md:p-6"><fieldset disabled={isLocked} className="w-full disabled:opacity-60">
      <div className="grid gap-5 md:grid-cols-2">
        <Field label="Nama penjual"><input list="purchase-suppliers" className="input" value={form.name} onChange={(event) => { const name = event.target.value; const supplier = suppliers.find((item) => item.name.trim().toLocaleLowerCase('id-ID') === name.trim().toLocaleLowerCase('id-ID')); setForm((current) => ({ ...current, name, supplierId: supplier?.id || '', priceAdjustmentPerKg: supplier?.priceAdjustmentPerKg ?? null })) }} placeholder="Ketik atau pilih nama penjual" autoComplete="off" /><datalist id="purchase-suppliers">{suppliers.map((supplier) => <option key={supplier.id} value={supplier.name} />)}</datalist></Field>
        {kind === 'buah' && <Field label="CV"><select className="input" value={form.cv} onChange={(event) => setForm({ ...form, cv: event.target.value })}>{CVS.map((cv) => <option key={cv}>{cv}</option>)}</select></Field>}
        {kind === 'brondolan' && <>
          <Field label="Berat kotor (kg)"><input type="text" inputMode="decimal" className="input" value={form.grossKg} onChange={(event) => { const grossKg = formatNumericInput(event.target.value); setForm((current) => ({ ...current, grossKg, netKg: autoNetKg(grossKg, parsePercent(current.deductionPercent || '0')) > 0 ? numberToInput(autoNetKg(grossKg, parsePercent(current.deductionPercent || '0'))) : '' })) }} placeholder="mis. 1.880" /></Field>
          <Field label="Potongan (%)"><input type="text" inputMode="decimal" className="input" value={form.deductionPercent} onChange={(event) => { const deductionPercent = event.target.value.replace(/[^0-9.,]/g, ''); const percent = parsePercent(deductionPercent); setForm((current) => ({ ...current, deductionPercent, ...(Number.isFinite(percent) && percent >= 0 && percent <= 100 ? { netKg: autoNetKg(current.grossKg, percent) > 0 ? numberToInput(autoNetKg(current.grossKg, percent)) : '' } : {}) })) }} placeholder="mis. 8,5" /><p className="mt-1 text-xs text-ink-500">Potongan kg dibulatkan ke kilogram terdekat.</p></Field>
          <Field label="Berat bersih (kg)"><input type="text" inputMode="decimal" className="input" value={form.netKg} onChange={(event) => setForm({ ...form, netKg: formatNumericInput(event.target.value) })} placeholder="Otomatis, bisa dikoreksi" /></Field>
          <Field label="Harga/kg bersih (Rp)"><input type="text" inputMode="numeric" className="input" value={form.pricePerKg} onChange={(event) => setForm({ ...form, pricePerKg: formatNumericInput(event.target.value) })} placeholder="Mengikuti transaksi terakhir" /></Field>
          <Field label="Metode pembayaran"><select className="input" value={form.paymentMethod} onChange={(event) => { setForm({ ...form, paymentMethod: event.target.value }); setError('') }}><option value="cash">Kas Kebun</option><option value="transfer">Transfer</option><option value="personal">Talangan pribadi (diganti dari kas nanti)</option></select></Field>
          <div><p className="label">Status pembayaran</p><PaymentPicker value={form.paymentStatus} onChange={(paymentStatus) => setForm({ ...form, paymentStatus })} /></div>
          <Field label="Catatan"><input className="input" value={form.note} onChange={(event) => setForm({ ...form, note: event.target.value })} placeholder="mis. potongan sortasi" /></Field>
        </>}
        {kind === 'buah' && <><Field label="Metode pembayaran"><select className="input" value={form.paymentMethod} onChange={(event) => { setForm({ ...form, paymentMethod: event.target.value }); setError('') }}><option value="cash">Kas Kebun</option><option value="transfer">Transfer</option><option value="personal">Talangan pribadi (diganti dari kas nanti)</option></select></Field><Field label="Berat kotor (kg)"><input type="text" inputMode="decimal" className="input" value={form.grossKg} onChange={(event) => setForm({ ...form, grossKg: formatNumericInput(event.target.value) })} placeholder="mis. 1.250" /></Field><Field label="Berat bersih (kg)"><input type="text" inputMode="decimal" className="input" value={form.netKg} onChange={(event) => setForm({ ...form, netKg: formatNumericInput(event.target.value) })} placeholder="mis. 1.210" /></Field><div><p className="label">Status pembayaran</p><PaymentPicker value={form.paymentStatus} onChange={(paymentStatus) => setForm({ ...form, paymentStatus })} /></div><Field label="Harga per kg bersih (Rp)"><input type="text" inputMode="numeric" className="input" value={form.pricePerKg} onChange={(event) => setForm({ ...form, pricePerKg: formatNumericInput(event.target.value) })} placeholder="mis. 2.300" /></Field><Field label="Catatan"><input className="input" value={form.note} onChange={(event) => setForm({ ...form, note: event.target.value })} placeholder="Catatan (opsional)" /></Field></>}
      </div>
      <p className={`mt-4 rounded-md px-3 py-2 text-xs ${externalPayment ? 'bg-blue-50 text-blue-800' : 'bg-plantation-700/8 text-plantation-800'}`}>{form.paymentMethod === 'transfer' ? 'Dibayar melalui transfer; transaksi tetap tercatat tetapi tidak mengurangi kas kebun.' : form.paymentMethod === 'personal' ? 'Pembelian ini dibayar dulu dengan uang pribadi. Catatan pembelian tetap masuk pada tanggal kejadian dan kas kebun tidak dipotong hari ini; catat penggantian di tanggal kas dibayarkan.' : 'Pembelian dibayar melalui Kas Kebun dan akan mengurangi saldo kas.'}</p>
      {kind === 'brondolan' && formAdjustment > 0 && <p className="mt-3 rounded-md bg-gold-400/10 px-3 py-2 text-xs text-gold-700">Isi harga dasar saja. Tambahan {formatRupiah(formAdjustment)}/kg untuk penjual ini dihitung otomatis{parseAmount(form.pricePerKg) > 0 ? <>, jadi harga dibayar <b>{formatRupiah(parseAmount(form.pricePerKg) + formAdjustment)}/kg</b></> : null}.</p>}
      <div className="mt-6 flex flex-wrap items-center justify-between gap-4 border-t border-ink-900/8 pt-5"><div><p className="text-xs text-ink-500">Total (berat bersih × harga/kg termasuk tarif penjual)</p><p className="font-display text-2xl text-plantation-900">{formatRupiah(total)}</p></div><button type="submit" className="btn-primary"><Plus size={16} /> Simpan pembelian</button></div>
      {error && <p className="mt-4 rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
    </fieldset></form>
    <section className="card mt-5 overflow-hidden"><div className="flex flex-wrap items-center justify-between gap-3 border-b border-ink-900/10 px-5 py-4"><div><h2 className="text-sm font-semibold text-ink-800">Pembelian {kind === 'buah' ? 'buah' : 'brondolan'} · {formatShortDate(date)}</h2><p className="mt-1 text-xs text-ink-500">Semua pembelian pada tanggal yang dipilih ditampilkan. Transfer tidak mengurangi kas. Kas keluar juga tercatat di tabel ini.</p></div><div className="flex items-center gap-3"><span className="rounded-full bg-plantation-700/10 px-3 py-1 text-xs font-medium text-plantation-700">{dailyEntries.length} catatan</span><button type="button" disabled={isLocked || !summary.exists} onClick={() => { setLoanForm({ type: 'loan', category: 'Pinjaman', name: '', supplierId: '', priceAdjustmentPerKg: null, amount: '', reason: '', relatedDate: date, cv: CVS[0], grossKg: '', netKg: '', pricePerKg: '', note: '' }); setLoanError(''); setLoanSuccess(''); setShowLoan(true) }} className="btn-primary !px-3 !py-2 text-xs disabled:cursor-not-allowed disabled:opacity-50"><HandCoins size={15} /> Catat kas keluar / ganti talangan</button></div></div><div className="grid gap-3 p-3 md:hidden">{visibleDailyEntries.length ? visibleDailyEntries.map(({ type, item }) => <article key={item.id} className="rounded-xl border border-ink-900/10 bg-white p-4"><div className="flex items-start justify-between gap-3"><div className="min-w-0"><p className="truncate font-semibold text-ink-900">{type === 'loan' ? item.name : item.name || 'Tidak dicatat'}</p><p className="mt-1 text-xs text-ink-500">{type === 'loan' ? item.category || 'Kas keluar' : item.time || 'Tidak dicatat'}</p></div><span className="rounded-full bg-plantation-700/10 px-2 py-1 text-xs text-plantation-800">{type === 'loan' ? 'Kas keluar' : (item.paymentStatus || 'paid') === 'unpaid' ? 'Belum bayar' : 'Sudah bayar'}</span></div><div className="mt-3 grid grid-cols-2 gap-2 border-t border-ink-900/8 pt-3 text-xs"><div><span className="block text-ink-500">Berat bersih</span><b className="mt-1 block text-sm">{type === 'loan' ? '—' : `${Number(item.netKg ?? item.weightKg ?? 0).toLocaleString('id-ID')} kg`}</b>{kind === 'brondolan' && type !== 'loan' && <span className="mt-0.5 block text-ink-500">Potongan {deductionPercentLabel(item)}</span>}</div><div><span className="block text-ink-500">Total</span><b className="mt-1 block text-sm text-plantation-900">{formatRupiah(type === 'loan' ? item.amount : reportedPurchaseTotal(item, supplierMap, kind))}</b></div></div><p className="mt-2 text-xs text-ink-500">{type === 'loan' ? item.reason : item.note || 'Tidak ada catatan'}</p></article>) : <p className="rounded-lg bg-paper-100 px-4 py-8 text-center text-sm text-ink-500">Belum ada catatan pada tanggal ini.</p>}</div><div className="hidden overflow-x-auto md:block"><table className="dense-table w-full"><thead><tr><th className="table-head">No.</th><th className="table-head">Waktu</th>{kind === 'buah' && <th className="table-head">CV</th>}<th className="table-head">Nama</th><th className="table-head">Status</th><th className="table-head">Metode</th><th className="table-head">Berat kotor</th>{kind === 'brondolan' && <th className="table-head">Potongan</th>}<th className="table-head">Berat bersih</th><th className="table-head">Harga/kg</th><th className="table-head">Total</th><th className="table-head">Catatan / alasan</th>{kind === 'brondolan' && <th className="table-head">Aksi</th>}</tr></thead><tbody>{dailyEntries.length === 0 ? <tr><td colSpan={12} className="table-cell py-8 text-center text-ink-500">Belum ada catatan pada tanggal ini.</td></tr> : visibleDailyEntries.map(({ type, item }, index) => { if (type === 'loan') { const pendingDelete = cancellationRequests.some((request) => request.kind === 'cashLoanDeletion' && request.cashLoanId === item.id && request.status === 'pending'); const time = item.createdAt ? new Date(item.createdAt).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }) : '—'; return <tr key={item.id} className="bg-gold-400/5"><td className="table-cell text-ink-500">{(dailyPage - 1) * TABLE_PAGE_SIZE + index + 1}</td><td className="table-cell">{time}</td>{kind === 'buah' && <td className="table-cell">—</td>}<td className="table-cell font-medium"><span className="mr-2 rounded-full bg-gold-400/15 px-2 py-1 text-xs font-medium text-gold-700">Pinjaman Kas</span>{item.name}</td><td className="table-cell">—</td><td className="table-cell">Bayar Kas</td>{kind === 'brondolan' && <td className="table-cell">—</td>}<td className="table-cell">—</td><td className="table-cell">—</td><td className="table-cell">—</td><td className="table-cell font-semibold text-plantation-900"><span className="mb-1 block text-xs font-normal text-ink-500">{item.category || 'Pinjaman'}</span>{formatRupiah(item.amount)}</td><td className="table-cell">{item.relatedDate && <span className="mb-1 block text-xs text-ink-500">Tanggal kejadian: {formatShortDate(item.relatedDate)}</span>}{item.reason}</td>{kind === 'brondolan' && <td className="table-cell">{pendingDelete ? <span className="text-xs font-medium text-gold-600">Menunggu owner</span> : <button type="button" disabled={isLocked || item.adminId !== currentUser.id} onClick={() => { setLoanDeleteError(''); setLoanDeleteReason(''); setLoanDeleteTarget(item) }} className="rounded-md p-2 text-ink-500 transition hover:bg-red-50 hover:text-red-700 disabled:cursor-not-allowed disabled:opacity-40" title={isLocked ? 'Kas ditutup' : item.adminId !== currentUser.id ? 'Hanya pencatat pinjaman yang dapat mengajukan penghapusan' : 'Ajukan penghapusan'} aria-label={`Ajukan penghapusan pinjaman ${item.name}`}><FileX2 size={16} /></button>}</td>}</tr> } return <tr key={item.id}><td className="table-cell text-ink-500">{(dailyPage - 1) * TABLE_PAGE_SIZE + index + 1}</td><td className="table-cell">{item.time || '—'}</td>{kind === 'buah' && <td className="table-cell">{item.cv || '—'}</td>}<td className="table-cell font-medium">{item.name || '—'}</td><td className="table-cell"><span className={`rounded-full px-2 py-1 text-xs font-medium ${(item.paymentStatus || 'paid') === 'unpaid' ? 'bg-gold-400/15 text-gold-600' : 'bg-plantation-700/10 text-plantation-700'}`}>{(item.paymentStatus || 'paid') === 'unpaid' ? 'Belum bayar' : 'Sudah bayar'}</span></td><td className="table-cell">{item.paymentMethod === 'transfer' ? 'Transfer' : item.paymentMethod === 'personal' ? 'Talangan pribadi' : 'Kas Kebun'}</td><td className="table-cell">{Number(item.grossKg ?? item.weightKg ?? 0).toLocaleString('id-ID')} kg</td>{kind === 'brondolan' && <td className="table-cell">{deductionPercentLabel(item)}</td>}<td className="table-cell">{Number(item.netKg ?? item.weightKg ?? 0).toLocaleString('id-ID')} kg</td><td className="table-cell">{formatRupiah(reportedPurchasePrice(item, supplierMap, kind))}</td><td className="table-cell font-medium">{formatRupiah(reportedPurchaseTotal(item, supplierMap, kind))}</td><td className="table-cell">{item.note || '—'}</td>{kind === 'brondolan' && <td className="table-cell">—</td>}</tr> })}</tbody></table></div><TablePagination page={dailyPage} pages={dailyPageCount} onChange={setDailyPage} pageSize={TABLE_PAGE_SIZE} /></section>
    <Modal open={showUnlockRequest} onClose={() => setShowUnlockRequest(false)} title={`Ajukan buka kas ${formatShortDate(date)}`}><form onSubmit={submitUnlockRequest} className="space-y-4"><p className="text-sm text-ink-700">Owner perlu membuka kas tanggal ini sebelum pembelian lampau dapat dicatat.</p><div><label className="label" htmlFor="purchase-unlock-reason">Alasan</label><textarea id="purchase-unlock-reason" className="input min-h-24" value={unlockReason} onChange={(event) => { setUnlockReason(event.target.value); setUnlockError('') }} placeholder="Contoh: pembelian tanggal tersebut belum sempat dicatat" required autoFocus /></div>{unlockError && <p role="alert" className="text-sm text-red-700">{unlockError}</p>}<div className="flex justify-end gap-3"><button type="button" className="btn-ghost" onClick={() => setShowUnlockRequest(false)}>Batal</button><button type="submit" className="btn-primary"><CircleAlert size={16} /> Kirim permintaan</button></div></form></Modal>
    <Modal open={showCloseCash} onClose={() => setShowCloseCash(false)} title={`Tutup kas ${formatShortDate(date)}`}><form onSubmit={submitCloseCash} className="space-y-4"><p className="text-sm leading-relaxed text-ink-600">Kas tanggal ini akan ditutup kembali. Masukkan jumlah uang fisik yang tersisa.</p><div className="grid grid-cols-2 gap-3 rounded-xl border border-plantation-900/10 bg-plantation-50/70 p-4"><div><p className="text-xs text-ink-500">Sisa menurut sistem</p><p className="mt-1 font-display text-lg text-plantation-900">{formatRupiah(summary.remaining)}</p></div><div><p className="text-xs text-ink-500">Hitungan fisik</p><p className="mt-1 font-display text-lg text-plantation-900">{formatRupiah(parseAmount(countedCashInput))}</p></div><div className="col-span-2 border-t border-plantation-900/10 pt-3"><p className="text-xs text-ink-500">Selisih kas</p><p className={`mt-1 font-semibold ${parseAmount(countedCashInput) - summary.remaining < 0 ? 'text-red-700' : 'text-plantation-800'}`}>{parseAmount(countedCashInput) - summary.remaining > 0 ? '+' : ''}{formatRupiah(parseAmount(countedCashInput) - summary.remaining)}</p></div></div><div><label className="label" htmlFor="purchase-counted-cash">Uang kas fisik tersisa (Rp)</label><input id="purchase-counted-cash" inputMode="numeric" className="input" value={countedCashInput} onChange={(event) => { setCountedCashInput(formatNumericInput(event.target.value)); setCloseCashError('') }} autoFocus required /></div>{closeCashError && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{closeCashError}</p>}<div className="flex justify-end gap-3"><button type="button" className="btn-ghost" onClick={() => setShowCloseCash(false)}>Batal</button><button type="submit" className="btn-primary"><Lock size={16} /> Simpan &amp; tutup kas</button></div></form></Modal>
    <Modal open={showCashSetupRequest} onClose={() => setShowCashSetupRequest(false)} title={`Ajukan kas awal ${formatShortDate(date)}`}><form onSubmit={submitCashSetupRequest} className="space-y-4"><p className="text-sm text-ink-700">Owner menetapkan kas awal tanggal ini terlebih dahulu. Setelah disetujui, Anda dapat melanjutkan pencatatan pembelian.</p><div><label className="label" htmlFor="historical-cash-amount">Kas awal yang diusulkan (Rp)</label><input id="historical-cash-amount" type="text" inputMode="numeric" className="input" value={cashSetupForm.amount} onChange={(event) => setCashSetupForm({ ...cashSetupForm, amount: formatNumericInput(event.target.value) })} placeholder="mis. 10.000.000" required autoFocus /></div><div><label className="label" htmlFor="historical-cash-reason">Alasan / keterangan</label><textarea id="historical-cash-reason" className="input min-h-24" value={cashSetupForm.reason} onChange={(event) => { setCashSetupForm({ ...cashSetupForm, reason: event.target.value }); setCashSetupError('') }} placeholder="Contoh: input transaksi yang tertinggal tanggal ini" required /></div>{cashSetupError && <p role="alert" className="text-sm text-red-700">{cashSetupError}</p>}<div className="flex justify-end gap-3"><button type="button" className="btn-ghost" onClick={() => setShowCashSetupRequest(false)}>Batal</button><button type="submit" className="btn-primary">Kirim ke owner</button></div></form></Modal>
    <Modal open={showLoan} onClose={() => setShowLoan(false)} title={`Catat kas keluar · ${formatShortDate(date)}`}><form onSubmit={submitLoan} className="space-y-4"><p className="text-sm text-ink-600">Tanggal kas keluar adalah <b>{formatShortDate(date)}</b>. Penggantian talangan tetap mencatat pembelian pada tanggal kejadian dan mengurangi kas pada tanggal ini.</p><div><label className="label" htmlFor="purchase-loan-type">Jenis catatan</label><select id="purchase-loan-type" className="input" value={loanForm.type} onChange={(event) => setLoanForm({ ...loanForm, type: event.target.value })}><option value="loan">Kas keluar biasa</option><option value="purchase">Penggantian talangan pembelian</option></select></div>{loanForm.type === 'loan' && <Field label="Kategori kas keluar"><select className="input" value={loanForm.category} onChange={(event) => setLoanForm({ ...loanForm, category: event.target.value })}>{CASH_OUT_CATEGORIES.map((category) => <option key={category}>{category}</option>)}</select></Field>}<div className="grid gap-4 sm:grid-cols-2"><Field label={loanForm.type === 'purchase' ? 'Nama penjual' : 'Nama penerima'}><input list={loanForm.type === 'purchase' ? 'purchase-suppliers' : undefined} className="input" value={loanForm.name} onChange={(event) => { const name = event.target.value; const supplier = suppliers.find((item) => item.name.trim().toLocaleLowerCase('id-ID') === name.trim().toLocaleLowerCase('id-ID')); setLoanForm({ ...loanForm, name, supplierId: supplier?.id || '', priceAdjustmentPerKg: supplier?.priceAdjustmentPerKg ?? null }) }} placeholder={loanForm.type === 'purchase' ? 'Contoh: Pak Andi' : 'Contoh: Anton'} required /></Field><Field label="Tanggal kejadian / pembelian"><input type="date" max={date} className="input" value={loanForm.relatedDate} onChange={(event) => setLoanForm({ ...loanForm, relatedDate: event.target.value })} required /></Field></div>{loanForm.type === 'purchase' && <><div className="grid gap-4 sm:grid-cols-2">{kind === 'buah' && <Field label="CV"><select className="input" value={loanForm.cv} onChange={(event) => setLoanForm({ ...loanForm, cv: event.target.value })}>{CVS.map((cv) => <option key={cv}>{cv}</option>)}</select></Field>}<Field label="Berat kotor (kg)"><input type="text" inputMode="decimal" className="input" value={loanForm.grossKg} onChange={(event) => setLoanForm({ ...loanForm, grossKg: formatNumericInput(event.target.value) })} placeholder="mis. 1.250" required /></Field><Field label="Berat bersih (kg)"><input type="text" inputMode="decimal" className="input" value={loanForm.netKg} onChange={(event) => setLoanForm({ ...loanForm, netKg: formatNumericInput(event.target.value) })} placeholder="mis. 1.210" required /></Field><Field label="Harga/kg bersih (Rp)"><input type="text" inputMode="numeric" className="input" value={loanForm.pricePerKg} onChange={(event) => setLoanForm({ ...loanForm, pricePerKg: formatNumericInput(event.target.value) })} placeholder="mis. 2.300" required /></Field></div><div><label className="label" htmlFor="purchase-loan-purchase-note">Catatan pembelian</label><input id="purchase-loan-purchase-note" className="input" value={loanForm.note} onChange={(event) => setLoanForm({ ...loanForm, note: event.target.value })} placeholder="Catatan tambahan (opsional)" /></div><div className="rounded-md bg-plantation-700/8 px-3 py-2 text-sm text-plantation-900">Berat kotor dan bersih masuk ke tabel pembelian tanggal {loanForm.relatedDate ? formatShortDate(loanForm.relatedDate) : 'kejadian'}. Nilai penggantian: <b>{formatRupiah(loanPurchaseTotal)}</b> (berat bersih × harga/kg{loanAdjustment > 0 ? `, sudah termasuk tambahan ${formatRupiah(loanAdjustment)}/kg` : ''}).</div></>}{loanForm.type === 'loan' && <Field label="Jumlah kas keluar (Rp)"><input className="input" inputMode="numeric" value={loanForm.amount} onChange={(event) => setLoanForm({ ...loanForm, amount: formatNumericInput(event.target.value) })} placeholder="Contoh: 500.000" required /></Field>}<div><label className="label" htmlFor="purchase-loan-reason">Alasan / keterangan kas</label><textarea id="purchase-loan-reason" className="input min-h-20" value={loanForm.reason} onChange={(event) => setLoanForm({ ...loanForm, reason: event.target.value })} placeholder={loanForm.type === 'purchase' ? 'Contoh: mengganti uang pribadi yang dipakai saat kas kemarin tutup' : 'Contoh: kebutuhan keluarga'} required /></div><p className="text-xs text-ink-500">Kas tersedia {formatShortDate(date)}: {formatRupiah(summary.remaining)}. Hanya tanggal ini yang dipotong.</p>{loanError && <p role="alert" className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">{loanError}</p>}<div className="flex justify-end gap-3"><button type="button" className="btn-ghost" onClick={() => setShowLoan(false)}>Batal</button><button type="submit" className="btn-primary"><HandCoins size={16} /> Simpan catatan</button></div></form></Modal>
    <Modal open={!!loanDeleteTarget} onClose={() => { setLoanDeleteTarget(null); setLoanDeleteError('') }} title="Ajukan penghapusan pinjaman"><form onSubmit={submitLoanDeletion} className="space-y-4"><p className="text-sm leading-relaxed text-ink-700">Permintaan menghapus pinjaman <b>{loanDeleteTarget?.name}</b> sebesar <b>{formatRupiah(loanDeleteTarget?.amount)}</b> dikirim ke owner. Catatan dan saldo kas tidak berubah sampai owner menyetujui.</p><div><label className="label" htmlFor="purchase-loan-delete-reason">Alasan penghapusan</label><textarea id="purchase-loan-delete-reason" className="input min-h-24" value={loanDeleteReason} onChange={(event) => { setLoanDeleteReason(event.target.value); setLoanDeleteError('') }} placeholder="Contoh: nominal pinjaman salah dicatat" required autoFocus /></div>{loanDeleteError && <p role="alert" className="text-sm text-red-700">{loanDeleteError}</p>}<div className="flex justify-end gap-3"><button type="button" className="btn-ghost" onClick={() => setLoanDeleteTarget(null)}>Batal</button><button type="submit" className="btn-danger"><FileX2 size={16} /> Kirim ke owner</button></div></form></Modal>
  </div>
}

function Field({ label, children }) { return <label className="block"><span className="label">{label}</span>{children}</label> }
function PaymentPicker({ value, onChange }) { return <div className="grid grid-cols-2 gap-2"><button type="button" onClick={() => onChange('paid')} className={`inline-flex items-center justify-center gap-1.5 rounded-md border px-2 py-2 text-sm font-medium ${value === 'paid' ? 'border-plantation-700 bg-plantation-700/10 text-plantation-700' : 'border-ink-900/10 text-ink-500'}`}><CheckCircle2 size={15} /> Sudah bayar</button><button type="button" onClick={() => onChange('unpaid')} className={`inline-flex items-center justify-center gap-1.5 rounded-md border px-2 py-2 text-sm font-medium ${value === 'unpaid' ? 'border-gold-500 bg-gold-400/15 text-gold-600' : 'border-ink-900/10 text-ink-500'}`}><Clock3 size={15} /> Belum bayar</button></div> }
