import React, { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { ArrowRight, CalendarDays, ChevronRight, Clock3, Mountain, NotebookPen, Send, ShieldCheck, Trash2 } from 'lucide-react'
import { useData } from '../../context/DataContext'
import { useAuth } from '../../context/AuthContext'
import StatCard from '../../components/StatCard'
import DashboardScene from '../../components/DashboardScene'
import { addDays, formatRupiah, formatShortDate, startOfWeek, toDateKey, todayKey } from '../../lib/dateUtils'
import { STONE_TYPES, canonicalStoneType } from '../../lib/stoneUtils'
import { countPendingRequests } from '../../config/navigation'
import { SHOW_FRUIT_PURCHASES } from '../../config/features'
import { reportedPurchaseTotal } from '../../lib/purchaseCalculations'
import { loadItem, saveItem } from '../../lib/storage'

const RANGES = [{ label: '7 hari', value: 7 }, { label: '15 hari', value: 15 }, { label: '1 bulan', value: 'month' }]
const kgText = (kg) => `${Number(kg || 0).toLocaleString('id-ID', { maximumFractionDigits: 1 })} kg`

export default function OwnerDashboard() {
  const { currentUser } = useAuth()
  const { transactions, supplierMap, stoneSales, getCashSummary, cloudReady, cashOpeningNotes, cancellationRequests, cashUnlockRequests } = useData()
  const navigate = useNavigate()
  const [chartRange, setChartRange] = useState(7)
  const reminderKey = `ownerReminder_${currentUser?.id || 'owner'}`
  const [reminders, setReminders] = useState(() => {
    const saved = loadItem(reminderKey, [])
    if (Array.isArray(saved)) return saved
    return typeof saved === 'string' && saved.trim()
      ? [{ id: `legacy-${Date.now()}`, text: saved.trim(), createdAt: new Date().toISOString() }]
      : []
  })
  const [reminderDraft, setReminderDraft] = useState('')
  const [reminderMessage, setReminderMessage] = useState('')
  const today = todayKey()
  const cashToday = getCashSummary(today)
  const visibleTransactions = useMemo(() => transactions.filter((item) => SHOW_FRUIT_PURCHASES || item.kind === 'brondolan'), [transactions])
  const stats = useMemo(() => {
    const now = new Date(); const scoped = (start) => visibleTransactions.filter((t) => t.status !== 'voided' && t.date >= start && t.date <= today)
    return { today: scoped(today), week: scoped(toDateKey(startOfWeek(now))), month: scoped(`${today.slice(0, 7)}-01`) }
  }, [visibleTransactions, today])
  const chartData = useMemo(() => {
    const now = new Date()
    const start = chartRange === 'month'
      ? new Date(now.getFullYear(), now.getMonth(), 1)
      : addDays(now, -chartRange + 1)
    const days = Math.floor((toDateKey(now) > toDateKey(start) ? (new Date(toDateKey(now)) - new Date(toDateKey(start))) : 0) / 86_400_000) + 1
    const endKey = toDateKey(now)
    const startKey = toDateKey(start)
    const transactionsByDate = new Map()
    for (const transaction of visibleTransactions) {
      if (transaction.status === 'voided' || transaction.date < startKey || transaction.date > endKey) continue
      const day = transactionsByDate.get(transaction.date) || []
      day.push(transaction)
      transactionsByDate.set(transaction.date, day)
    }
    return Array.from({ length: days }, (_, index) => {
      const key = toDateKey(addDays(start, index)); const day = transactionsByDate.get(key) || []
      return { key, label: formatShortDate(key), volume: day.reduce((total, item) => total + Number(item.netKg ?? item.weightKg ?? 0), 0), total: day.reduce((total, item) => total + reportedPurchaseTotal(item, supplierMap, item.kind || 'buah'), 0) }
    })
  }, [visibleTransactions, supplierMap, chartRange])
  const stoneSalesToday = useMemo(() => stoneSales.filter((sale) => sale.date === today), [stoneSales, today])
  const stoneSaleBreakdown = STONE_TYPES.map((type) => ({ type, kg: stoneSalesToday.filter((sale) => canonicalStoneType(sale.type) === type).reduce((total, sale) => total + Number(sale.netKg || 0), 0) })).filter((item) => item.kg > 0)
  const stoneKgToday = stoneSaleBreakdown.reduce((total, item) => total + item.kg, 0)
  const unpaidToday = stats.today.filter((transaction) => transaction.paymentStatus === 'unpaid')
  const unpaidTotal = unpaidToday.reduce((total, item) => total + reportedPurchaseTotal(item, supplierMap, item.kind || 'buah'), 0)
  const greeting = greetingForHour(new Date().getHours())
  const pendingRequests = countPendingRequests(cancellationRequests, cashUnlockRequests)
  const purchaseLabel = SHOW_FRUIT_PURCHASES ? 'Pembelian' : 'Brondolan'
  const cashStatus = cashToday.status === 'locked' ? 'Sudah ditutup' : cashToday.exists ? 'Kas aktif' : 'Belum diatur'
  const cashRows = [
    ['Kas awal', cashToday.exists ? formatRupiah(cashToday.initialAmount) : 'Belum diatur'],
    ['Kas masuk', `+${formatRupiah(cashToday.totalTopup + (cashToday.totalLoanRepayments || 0))}`],
    ['Pembelian via kas', `−${formatRupiah(cashToday.totalPurchaseUsed)}`],
    ...(cashToday.totalUsed > cashToday.totalPurchaseUsed ? [['Modal batu', `−${formatRupiah(cashToday.totalUsed - cashToday.totalPurchaseUsed)}`]] : []),
    ['Kas keluar', `−${formatRupiah(cashToday.totalLoans)}`],
  ]
  const purchaseCards = [
    { label: `${purchaseLabel} bersih hari ini`, rows: stats.today, to: '/owner/pembelian/hari-ini' },
    { label: `${purchaseLabel} bersih minggu ini`, rows: stats.week, to: '/owner/pembelian/minggu-ini' },
    { label: `${purchaseLabel} bersih bulan ini`, rows: stats.month, to: '/owner/pembelian/bulan-ini' },
  ]
  function sendReminder(event) {
    event.preventDefault()
    const text = reminderDraft.trim()
    if (!text) return
    const next = [{ id: `note-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, text, createdAt: new Date().toISOString() }, ...reminders]
    const saved = saveItem(reminderKey, next)
    if (saved) {
      setReminders(next)
      setReminderDraft('')
      setReminderMessage('Catatan ditambahkan.')
    } else {
      setReminderMessage('Catatan gagal disimpan. Periksa ruang penyimpanan browser.')
    }
  }

  function deleteReminder(id) {
    const next = reminders.filter((item) => item.id !== id)
    const saved = saveItem(reminderKey, next)
    if (saved) {
      setReminders(next)
      setReminderMessage('Catatan dihapus.')
    } else {
      setReminderMessage('Catatan gagal dihapus. Periksa ruang penyimpanan browser.')
    }
  }
  return <div className="mx-auto max-w-6xl px-4 py-6 md:px-8 md:py-9">
    <section className="dashboard-hero relative mb-6 overflow-hidden rounded-2xl bg-plantation-950 p-5 text-white sm:p-7">
      <DashboardScene />
      <div className="relative z-10 grid gap-6 lg:grid-cols-[minmax(0,1fr)_23rem] lg:items-center">
        <div>
          <p className="flex items-center gap-2 text-sm text-white/75"><CalendarDays size={15} className="text-gold-300" />{formatShortDate(today)}</p>
          <h1 className="mt-3 max-w-xl font-display text-3xl leading-tight text-white sm:text-4xl">{greeting}, {currentUser?.name || 'Pemilik'}.</h1>
          <p className="mt-2 max-w-md text-sm leading-6 text-white/75">{stats.today.length ? `${stats.today.length.toLocaleString('id-ID')} transaksi tercatat hari ini.` : 'Belum ada transaksi hari ini.'}</p>
          <div className="mt-5 flex flex-wrap gap-2.5">
            <button type="button" className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-gold-400 px-4 py-2.5 text-sm font-semibold text-plantation-950 transition hover:bg-gold-300" onClick={() => navigate('/owner/laporan')}>Buka laporan <ArrowRight size={16} /></button>
            <button type="button" className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-white/20 bg-plantation-950/60 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-plantation-800" onClick={() => navigate('/owner/operasional')}>Operasional kebun</button>
          </div>
        </div>
        <div className="rounded-2xl border border-white/10 bg-plantation-900 p-5" aria-busy={!cloudReady}>
          <div className="flex items-center justify-between gap-3 text-sm"><span className="text-white/75">Sisa kas hari ini</span><span className="rounded-full bg-white/10 px-2.5 py-1 text-xs font-medium text-white/90">{cashStatus}</span></div>
          {cloudReady ? <p className={`mt-1 font-display text-3xl font-medium lining-nums tabular-nums ${cashToday.remaining < 0 ? 'text-red-300' : 'text-gold-300'}`}>{formatRupiah(cashToday.remaining)}</p> : <span className="mt-2 block h-9 w-3/5 animate-pulse rounded bg-white/10" aria-label="Memuat angka" />}
          {cloudReady && <dl className="mt-4 space-y-1.5 border-t border-white/10 pt-3 text-sm">{cashRows.map(([label, value]) => <div key={label} className="flex justify-between gap-4"><dt className="text-white/70">{label}</dt><dd className="tabular-nums text-white/90">{value}</dd></div>)}</dl>}
        </div>
      </div>
    </section>

    {(pendingRequests > 0 || unpaidToday.length > 0) && <div className={`mb-6 grid gap-3 ${pendingRequests > 0 && unpaidToday.length > 0 ? 'lg:grid-cols-2' : ''}`}>
      {pendingRequests > 0 && <ActionNotice icon={<ShieldCheck size={18} />} title={`${pendingRequests} permintaan menunggu keputusan`} detail="Periksa di Kontrol Transaksi" onClick={() => navigate('/owner/kontrol-transaksi')} />}
      {unpaidToday.length > 0 && <ActionNotice icon={<Clock3 size={18} />} title={`${unpaidToday.length} pembelian belum dibayar hari ini`} detail={`Total ${formatRupiah(unpaidTotal)}`} onClick={() => navigate('/owner/laporan')} />}
    </div>}

    <div className="mb-8 grid gap-3 sm:grid-cols-3">
      {purchaseCards.map(({ label, rows, to }) => <StatCard key={to} label={label} loading={!cloudReady} onClick={() => navigate(to)} numericValue={rows.reduce((total, item) => total + Number(item.netKg ?? item.weightKg ?? 0), 0)} formatValue={kgText} sub={`${rows.length.toLocaleString('id-ID')} transaksi · ${formatRupiah(rows.reduce((total, item) => total + reportedPurchaseTotal(item, supplierMap, item.kind || 'buah'), 0))}`} />)}
    </div>

    <div className="mb-3 flex flex-wrap items-center justify-between gap-3"><h2 className="font-display text-xl text-plantation-950">Pergerakan pembelian</h2><div className="flex rounded-xl border border-ink-900/10 bg-white p-1" role="group" aria-label="Periode grafik">{RANGES.map((range) => <button key={range.value} type="button" aria-pressed={chartRange === range.value} onClick={() => setChartRange(range.value)} className={`min-h-9 rounded-lg px-3 text-xs font-medium transition-colors ${chartRange === range.value ? 'bg-plantation-900 text-paper-50' : 'text-ink-600 hover:bg-paper-100'}`}>{range.label}</button>)}</div></div>
    <div className="mb-8 grid gap-4 lg:grid-cols-2">
      <ChartCard title={`Volume ${purchaseLabel.toLowerCase()} (kg)`}><BarChart data={chartData} margin={CHART_MARGIN}><CartesianGrid stroke="#3A6B5822" vertical={false} /><XAxis {...dateAxis} /><YAxis {...valueAxis(chartData, 'volume')} tickFormatter={(value) => value.toLocaleString('id-ID')} /><Tooltip cursor={{ fill: '#3A6B5814' }} content={<ChartTooltip type="volume" />} /><Bar dataKey="volume" fill="#3A6B58" activeBar={{ fill: '#2A5245' }} radius={[4, 4, 0, 0]} maxBarSize={44} /></BarChart></ChartCard>
      <ChartCard title={`Nilai ${purchaseLabel.toLowerCase()} (rupiah)`}><LineChart data={chartData} margin={CHART_MARGIN}><CartesianGrid stroke="#3A6B5822" vertical={false} /><XAxis {...dateAxis} padding={{ left: 14, right: 14 }} /><YAxis {...valueAxis(chartData, 'total')} tickFormatter={formatCompactRupiah} /><Tooltip content={<ChartTooltip type="total" />} /><Line type="monotone" dataKey="total" stroke="#C98A2E" strokeWidth={2.5} dot={false} /></LineChart></ChartCard>
    </div>

    <div className="grid items-start gap-4 lg:grid-cols-2">
      <section className="card p-5">
        <div className="flex items-center gap-3"><span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-plantation-50 text-plantation-700"><Mountain size={19} /></span><h2 className="font-medium text-plantation-950">Penjualan batu hari ini</h2></div>
        <p className="mt-4 font-display text-3xl font-medium lining-nums text-plantation-950">{kgText(stoneKgToday)}</p>
        {stoneSaleBreakdown.length ? <dl className="mt-3 space-y-1.5 border-t border-ink-900/8 pt-3 text-sm">{stoneSaleBreakdown.map((item) => <div key={item.type} className="flex justify-between gap-4"><dt className="text-ink-600">{item.type}</dt><dd className="font-medium tabular-nums text-ink-800">{kgText(item.kg)}</dd></div>)}</dl> : <p className="mt-1 text-sm text-ink-500">Belum ada penjualan batu hari ini.</p>}
        <button type="button" className="btn-ghost mt-5" onClick={() => navigate('/owner/batu')}>Stok dan riwayat batu <ArrowRight size={16} /></button>
      </section>
    <section className="card p-5">
      <div className="mb-4 flex items-center gap-3"><span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gold-400/15 text-gold-700"><NotebookPen size={19} /></span><div><h2 className="font-medium text-plantation-950">Catatan</h2><p className="text-xs text-ink-500">Kirim pengingat singkat; tiap catatan tampil sendiri dan bisa dihapus.</p></div></div>
      <form onSubmit={sendReminder} className="flex flex-col gap-2 sm:flex-row sm:items-end">
        <div className="min-w-0 flex-1"><label className="label" htmlFor="owner-reminder">Tulis catatan</label><input id="owner-reminder" className="input" value={reminderDraft} onChange={(event) => { setReminderDraft(event.target.value); setReminderMessage('') }} placeholder="Contoh: ingat hubungi pemasok besok" maxLength={240} /></div>
        <button type="submit" className="btn-primary shrink-0" disabled={!reminderDraft.trim()}><Send size={16} /> Kirim</button>
      </form>
      <p aria-live="polite" className="mt-2 min-h-4 text-xs text-ink-500">{reminderMessage}</p>
      <div className="mt-2 max-h-72 space-y-2 overflow-y-auto">
        {reminders.length ? reminders.map((item) => <article key={item.id} className="flex items-start justify-between gap-3 rounded-lg border border-ink-900/10 bg-paper-50 px-3 py-2.5"><div className="min-w-0"><p className="whitespace-pre-wrap break-words text-sm text-ink-800">{item.text}</p><time className="mt-1 block text-[11px] text-ink-500">{item.createdAt ? new Date(item.createdAt).toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' }) : ''}</time></div><button type="button" className="rounded-md p-2 text-ink-500 transition hover:bg-red-50 hover:text-red-700" aria-label="Hapus catatan" title="Hapus catatan" onClick={() => deleteReminder(item.id)}><Trash2 size={16} /></button></article>) : <p className="rounded-lg bg-paper-50 px-3 py-4 text-center text-sm text-ink-500">Belum ada catatan. Tulis pengingat lalu tekan Kirim.</p>}
      </div>
    </section>
    </div>
    {cashOpeningNotes.length > 0 && <section className="card mt-6 p-5"><h2 className="text-sm font-semibold text-plantation-950">Catatan pengisian/penarikan kas awal</h2><div className="mt-3 space-y-2">{cashOpeningNotes.slice(0, 5).map((item) => <div key={item.id} className="flex flex-wrap justify-between gap-3 rounded-lg bg-paper-50 px-3 py-2 text-xs text-ink-600"><span>{formatShortDate(item.date)} · {item.direction === 'in' ? 'Pengisian' : 'Penarikan'} · {item.source}{item.note ? ` · ${item.note}` : ''}</span><b>{item.direction === 'in' ? '+' : '−'}{formatRupiah(item.amount)}</b></div>)}</div></section>}
  </div>
}
function ActionNotice({ icon, title, detail, onClick }) { return <button type="button" onClick={onClick} className="group flex w-full items-center gap-3 rounded-2xl border border-gold-500/35 bg-gold-400/10 px-4 py-3.5 text-left transition-colors hover:bg-gold-400/20"><span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gold-400/25 text-gold-700">{icon}</span><span className="min-w-0 flex-1"><span className="block font-medium text-plantation-950">{title}</span><span className="block text-sm text-ink-600">{detail}</span></span><ChevronRight size={18} className="shrink-0 text-gold-700 transition-transform group-hover:translate-x-0.5" /></button> }
function greetingForHour(hour) { return hour < 11 ? 'Selamat pagi' : hour < 15 ? 'Selamat siang' : hour < 18 ? 'Selamat sore' : 'Selamat malam' }
const CHART_MARGIN = { top: 8, right: 8, bottom: 0, left: 0 }
const axisStyle = { axisLine: false, tickLine: false, tick: { fontSize: 11, fill: '#66756B' } }
const dateAxis = { ...axisStyle, dataKey: 'label', tickFormatter: (label) => label.split(' ').slice(0, 2).join(' '), interval: 'preserveStartEnd', minTickGap: 14, tickMargin: 8 }
function valueAxis(data, key) { const max = niceMax(Math.max(...data.map((item) => item[key]), 0)); return { ...axisStyle, width: 52, domain: [0, max], ticks: [0, max * 0.25, max * 0.5, max * 0.75, max] } }
function ChartCard({ title, children }) { return <div className="card p-4 sm:p-5"><h3 className="mb-4 font-sans text-sm font-medium text-ink-700">{title}</h3><ResponsiveContainer width="100%" height={240}>{children}</ResponsiveContainer></div> }
function niceMax(value) { if (!value) return 4; const power = 10 ** Math.floor(Math.log10(value)); return [1, 1.2, 1.6, 2, 2.4, 3, 4, 5, 6, 8, 10].find((step) => step * power >= value) * power }
function formatCompactRupiah(value) { return value >= 1000000 ? `Rp${(value / 1000000).toLocaleString('id-ID', { maximumFractionDigits: 1 })}jt` : formatRupiah(value) }
function ChartTooltip({ active, payload, type }) { if (!active || !payload?.length) return null; const data = payload[0].payload; const value = type === 'volume' ? kgText(data.volume) : formatRupiah(data.total); return <div className="rounded-md border border-ink-900/15 bg-white px-3 py-2 shadow-soft"><p className="text-xs text-ink-500">{formatShortDate(data.key)}</p><p className="text-sm font-medium text-ink-900 mt-1">{type === 'volume' ? 'Volume' : 'Total pembelian'}: {value}</p></div> }
