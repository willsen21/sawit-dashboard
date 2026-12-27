import React, { useEffect, useMemo, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { CheckCircle2, ChevronLeft, ChevronRight, Copy, Download, Pencil, Save, Trash2, Wallet } from 'lucide-react'
import jsPDF from 'jspdf'
import autoTable from 'jspdf-autotable'
import { useData } from '../../context/DataContext'
import { useAuth } from '../../context/AuthContext'
import Modal from '../../components/Modal'
import {
  addDays,
  formatRupiah,
  formatShortDate,
  parseDateKey,
  startOfWeek,
  toDateKey,
  todayKey,
} from '../../lib/dateUtils'
import { PAGE_SIZE, Pagination } from './PurchaseDetails'
import StatCard from '../../components/StatCard'
import { deductionPercentLabel, newPurchaseAdjustment, reportedPurchasePrice, reportedPurchaseTotal } from '../../lib/purchaseCalculations'
import { formatRupiahInput, parseRupiahInput } from '../../lib/currencyInput'
import { formatKgInput, numberToInput } from '../../lib/kgUtils'
import { cashOutCategory } from '../../lib/cashOut'
import { buildDailyRecap } from '../../lib/dailyRecap'

const CVS = ['Sinar Mandiri', 'Jaya Agung']
const parseNumber = (value) => Number(String(value || '').replaceAll('.', '').replace(',', '.')) || 0
const QUICK_RANGES = ['Hari ini', 'Minggu ini', 'Bulan ini', 'Tahun ini', '30 hari terakhir']
const formatCsvDate = (key) => key.split('-').reverse().join('/')
const reportedPricePerKg = reportedPurchasePrice
const reportedTotal = reportedPurchaseTotal

function computeQuickRange(label) {
  const now = new Date()
  const today = toDateKey(now)
  switch (label) {
    case 'Hari ini':
      return [today, today]
    case 'Minggu ini':
      return [toDateKey(startOfWeek(now)), today]
    case 'Bulan ini':
      return [`${today.slice(0, 7)}-01`, today]
    case 'Tahun ini':
      return [`${today.slice(0, 4)}-01-01`, today]
    case '30 hari terakhir':
      return [toDateKey(addDays(now, -29)), today]
    default:
      return [today, today]
  }
}

function downloadCsv(rows, reportKind, range, supplierMap, cashDifferenceDays = []) {
  const isBrondolan = reportKind === 'brondolan'
  const header = ['Tanggal', ...(isBrondolan ? ['Jenis catatan'] : ['CV']), 'Nama', 'Status pembayaran', 'Metode pembayaran', 'Berat kotor (kg)', 'Berat bersih (kg)', 'Harga/kg bersih', 'Total / nominal', 'No. Nota', 'Catatan / alasan']
  const lines = rows.map(({ type = 'purchase', record }) => {
    const t = record
    const isLoan = type === 'loan'
    return [
      formatCsvDate(t.date),
      isBrondolan ? (isLoan ? 'Pinjaman Kas' : 'Brondolan') : (t.cv || 'Belum dipilih'),
      t.name || '',
      isLoan ? '—' : t.paymentStatus === 'unpaid' ? 'Belum bayar' : 'Sudah bayar',
      isLoan ? 'Bayar Kas' : t.paymentMethod === 'transfer' ? 'Transfer' : t.paymentMethod === 'personal' ? 'Talangan pribadi' : 'Kas Kebun',
      isLoan ? '—' : t.grossKg ?? t.weightKg ?? 0,
      isLoan ? '—' : t.netKg ?? t.weightKg ?? 0,
      isLoan ? '—' : reportedPricePerKg(t, supplierMap, reportKind),
      isLoan ? t.amount : reportedTotal(t, supplierMap, reportKind),
      isLoan ? '' : t.notaNumber || '',
      (isLoan ? `${t.relatedDate ? `Tanggal terkait ${formatCsvDate(t.relatedDate)} · ` : ''}${t.reason || ''}` : t.note || '').replaceAll(',', ';'),
    ]
  })
  const quote = (value) => `"${String(value ?? '').replaceAll('"', '""')}"`
  const csvRows = [header, ...lines]
  if (isBrondolan) {
    const excess = cashDifferenceDays.reduce((total, day) => total + Math.max(0, Number(day.cashDifference) || 0), 0)
    const shortage = cashDifferenceDays.reduce((total, day) => total + Math.max(0, -(Number(day.cashDifference) || 0)), 0)
    csvRows.push([], ['REKAP SELISIH KAS ADMIN'], ['Tanggal', 'Sisa menurut sistem (Rp)', 'Uang fisik admin (Rp)', 'Selisih kas (Rp)'])
    csvRows.push(...cashDifferenceDays.map((day) => [formatCsvDate(day.date), day.systemCashAtClose ?? '', day.countedCash ?? '', day.cashDifference]))
    csvRows.push(['TOTAL', '', '', excess - shortage], ['Total kelebihan (Rp)', excess], ['Total kekurangan (Rp)', shortage])
  }
  const csv = '\uFEFF' + csvRows.map((row) => row.map(quote).join(';')).join('\r\n')
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `laporan-${reportKind}-${range[0]}_${range[1]}.csv`
  a.click()
  URL.revokeObjectURL(url)
}

function downloadPdf(rows, supplierMap, range, reportKind, cashDifferenceDays = []) {
  const isBrondolan = reportKind === 'brondolan'
  const pdf = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' })
  const dateRange = `${formatShortDate(range[0])} — ${formatShortDate(range[1])}`
  const toPdfRow = ({ type = 'purchase', record: t }, index) => {
    const isLoan = type === 'loan'
    return [
      index + 1,
      formatShortDate(t.date),
      isBrondolan ? (isLoan ? 'Pinjaman Kas' : 'Brondolan') : (t.cv || 'Belum dipilih'),
      t.name || supplierMap[t.supplierId]?.name || '—',
      isLoan ? '—' : (t.paymentStatus || 'paid') === 'unpaid' ? 'Belum bayar' : 'Sudah bayar',
      isLoan ? 'Bayar Kas' : t.paymentMethod === 'transfer' ? 'Transfer' : t.paymentMethod === 'personal' ? 'Talangan pribadi' : 'Kas Kebun',
      isLoan ? '—' : `${Number(t.grossKg ?? t.weightKg ?? 0).toLocaleString('id-ID')} kg`,
      isLoan ? '—' : `${Number(t.netKg ?? t.weightKg ?? 0).toLocaleString('id-ID')} kg`,
      isLoan ? '—' : formatRupiah(reportedPricePerKg(t, supplierMap, reportKind)),
      formatRupiah(isLoan ? t.amount : reportedTotal(t, supplierMap, reportKind)),
      isLoan ? `${t.relatedDate ? `Terkait ${formatShortDate(t.relatedDate)} · ` : ''}${t.reason || '—'}` : t.note || '—',
    ]
  }

  pdf.setFontSize(11)
  pdf.text(dateRange, 14, 14)
  const tableHead = ['No.', 'Tanggal', isBrondolan ? 'Jenis catatan' : 'CV', 'Nama', 'Status', 'Metode', 'Berat kotor', 'Berat bersih', 'Harga/kg', 'Total / nominal', 'Catatan / alasan']
  const tableOptions = (startY, body) => ({
    startY,
    head: [tableHead],
    body,
    theme: 'grid',
    styles: { fontSize: 7.5, cellPadding: 2, valign: 'middle' },
    headStyles: { fillColor: [58, 107, 88], textColor: 255, fontStyle: 'bold' },
    margin: { left: 14, right: 14 },
  })
  if (isBrondolan) {
    const groups = rows.reduce((byDate, row) => {
      const date = row.record.date || '—'
      byDate.set(date, [...(byDate.get(date) || []), row])
      return byDate
    }, new Map())
    if (!groups.size) {
      pdf.setFont('helvetica', 'bold')
      pdf.setFontSize(10)
      pdf.text('TIDAK ADA TRANSAKSI PADA RENTANG INI', 14, 27)
      autoTable(pdf, tableOptions(31, [Array(11).fill('').map((value, index) => index === 3 ? 'Tidak ada transaksi pada rentang ini.' : value)]))
    } else {
      let lastY = 19
      for (const [date, dateRows] of groups) {
        let headingY = lastY + 9
        if (headingY > pdf.internal.pageSize.getHeight() - 32) {
          pdf.addPage()
          headingY = 17
        }
        pdf.setFont('helvetica', 'bold')
        pdf.setFontSize(10)
        pdf.setTextColor(36, 77, 62)
        pdf.text(`TANGGAL ${formatShortDate(date)} · ${dateRows.length} CATATAN`, 14, headingY)
        autoTable(pdf, tableOptions(headingY + 3, dateRows.map((row, index) => toPdfRow(row, index))))
        lastY = pdf.lastAutoTable.finalY
      }
      pdf.setTextColor(0, 0, 0)
    }
  } else {
    autoTable(pdf, tableOptions(19, rows.length
      ? rows.map((row, index) => toPdfRow(row, index))
      : [Array(11).fill('').map((value, index) => index === 3 ? 'Tidak ada transaksi pada rentang ini.' : value)]))
  }
  if (isBrondolan) {
    const totalExcess = cashDifferenceDays.reduce((total, day) => total + Math.max(0, Number(day.cashDifference) || 0), 0)
    const totalShortage = cashDifferenceDays.reduce((total, day) => total + Math.max(0, -(Number(day.cashDifference) || 0)), 0)
    let nextY = pdf.lastAutoTable.finalY + 10
    if (nextY > pdf.internal.pageSize.getHeight() - 35) {
      pdf.addPage()
      nextY = 18
    }
    pdf.setFontSize(11)
    pdf.setFont('helvetica', 'bold')
    pdf.text('REKAP SELISIH KAS ADMIN', 14, nextY)
    autoTable(pdf, {
      startY: nextY + 4,
      head: [['Tanggal', 'Sisa menurut sistem', 'Uang fisik admin', 'Selisih kas']],
      body: cashDifferenceDays.length
        ? cashDifferenceDays.map((day) => [formatShortDate(day.date), formatRupiah(day.systemCashAtClose), formatRupiah(day.countedCash), formatPdfSignedRupiah(day.cashDifference)])
        : [['—', '—', '—', 'Tidak ada penutupan kas dengan selisih tercatat']],
      foot: [['TOTAL', `Kelebihan ${formatRupiah(totalExcess)}`, `Kekurangan ${formatRupiah(totalShortage)}`, formatPdfSignedRupiah(totalExcess - totalShortage)]],
      theme: 'grid',
      styles: { fontSize: 8, cellPadding: 2.2, valign: 'middle' },
      headStyles: { fillColor: [58, 107, 88], textColor: 255, fontStyle: 'bold' },
      footStyles: { fillColor: [247, 244, 236], textColor: [45, 62, 53], fontStyle: 'bold' },
      margin: { left: 14, right: 14 },
    })
  }
  pdf.save(`laporan-${reportKind}-${range[0]}_${range[1]}.pdf`)
}

export default function Reports() {
  const { pathname } = useLocation()
  const reportKind = pathname.endsWith('/brondolan') ? 'brondolan' : 'buah'
  const { currentUser } = useAuth()
  const { transactions, cashLoans, dailyCash, supplierMap, updateTransaction, editTransaction, editCashLoan, deleteCashLoan, deleteTransaction, editDailyCashCount, getCashSummary } = useData()
  const [range, setRange] = useState(() => computeQuickRange('Hari ini'))
  const [activeQuick, setActiveQuick] = useState('Hari ini')
  const [brondolanView, setBrondolanView] = useState('daily')
  const [reportMonth, setReportMonth] = useState(() => todayKey().slice(0, 7))
  const [largeDifferenceLimit, setLargeDifferenceLimit] = useState(() => { const saved = window.localStorage.getItem('kebunkas_large_cash_difference_limit'); return saved === null ? 50000 : Math.max(0, Number(saved) || 0) })
  const [page, setPage] = useState(1)
  const [paymentStatus, setPaymentStatus] = useState('all')
  const [cvFilter, setCvFilter] = useState('all')
  const [paymentTarget, setPaymentTarget] = useState(null)
  const [dailyDetailFilter, setDailyDetailFilter] = useState(null)
  const [showCashDifferenceDetails, setShowCashDifferenceDetails] = useState(false)
  const [cashEditTarget, setCashEditTarget] = useState(null)
  const [recap, setRecap] = useState(null)
  const [cashEditValue, setCashEditValue] = useState('')
  const [cashEditError, setCashEditError] = useState('')
  const [editTarget, setEditTarget] = useState(null)
  const [editForm, setEditForm] = useState(null)
  const [editError, setEditError] = useState('')
  const [pendingEdit, setPendingEdit] = useState(null)
  const [loanEditTarget, setLoanEditTarget] = useState(null)
  const [loanEditForm, setLoanEditForm] = useState(null)
  const [loanEditError, setLoanEditError] = useState('')
  const [pendingLoanEdit, setPendingLoanEdit] = useState(null)
  const [deleteTarget, setDeleteTarget] = useState(null)
  const [deleteError, setDeleteError] = useState('')
  const [showExportOptions, setShowExportOptions] = useState(false)
  const [exportFormat, setExportFormat] = useState('pdf')
  const [exportRange, setExportRange] = useState(() => computeQuickRange('Hari ini'))

  const filtered = useMemo(() => {
    return transactions
      .filter((t) => t.status !== 'voided' && (t.kind || 'buah') === reportKind && t.date >= range[0] && t.date <= range[1] && (paymentStatus === 'all' || (t.paymentStatus || 'paid') === paymentStatus) && (reportKind === 'brondolan' || cvFilter === 'all' || (cvFilter === 'unassigned' ? !t.cv : t.cv === cvFilter)))
      .sort((a, b) => a.date.localeCompare(b.date) || String(a.time || '').localeCompare(String(b.time || '')))
  }, [transactions, reportKind, range, paymentStatus, cvFilter])
  const displayRows = useMemo(() => {
    const purchaseRows = filtered.map((record) => ({ type: 'purchase', record, sortTime: record.time || '00:00' }))
    const loanRows = reportKind === 'brondolan'
      ? cashLoans.filter((loan) => loan.date >= range[0] && loan.date <= range[1]).map((record) => ({ type: 'loan', record, sortTime: record.createdAt?.slice(11, 16) || '00:00' }))
      : []
    return [...purchaseRows, ...loanRows].sort((a, b) => a.record.date.localeCompare(b.record.date) || a.sortTime.localeCompare(b.sortTime))
  }, [filtered, cashLoans, reportKind, range])
  const summary = useMemo(() => {
    const totalWeight = filtered.reduce((s, t) => s + Number(t.netKg ?? t.weightKg ?? 0), 0)
    const totalGrossWeight = filtered.reduce((s, t) => s + Number(t.grossKg ?? t.weightKg ?? 0), 0)
    const totalValue = filtered.reduce((sum, t) => {
      return sum + reportedTotal(t, supplierMap, reportKind)
    }, 0)
    return { totalWeight, totalGrossWeight, totalValue, count: filtered.length }
  }, [filtered, reportKind, supplierMap])

  const brondolanProfit = useMemo(() => {
    if (reportKind !== 'brondolan' || range[0] !== range[1]) return null
    const rows = transactions
      .filter((transaction) => transaction.date === range[0] && transaction.status !== 'voided' && (transaction.kind || 'buah') === 'brondolan')
      .map((record) => {
        const name = record.name || supplierMap[record.supplierId]?.name || '—'
        const netKg = Number(record.netKg ?? record.weightKg ?? 0) || 0
        const isSpecialRate = /\(\s*(?:kojek|armini)\s*\)/i.test(name)
        const multiplier = isSpecialRate ? 20 : 30
        return { record, name, netKg, multiplier, amount: Math.round(netKg * multiplier) }
      })
    const gross = rows.reduce((sum, row) => sum + row.amount, 0)
    const deduction = Math.round(gross * 0.1)
    const afterDeduction = gross - deduction
    return { rows, gross, deduction, afterDeduction, final: Math.round(afterDeduction / 2) }
  }, [reportKind, range, transactions, supplierMap])

  const dailyClose = useMemo(() => {
    if (reportKind !== 'brondolan' || range[0] !== range[1]) return null
    const date = range[0]
    const records = transactions.filter((t) => t.date === date && t.status !== 'voided' && (t.kind || 'buah') === 'brondolan')
    const pricedRecords = records.map((t) => {
      const netKg = Number(t.netKg ?? t.weightKg ?? 0)
      const price = reportedPricePerKg(t, supplierMap, reportKind)
      return { ...t, reportNetKg: netKg, reportPrice: price, reportTotal: Math.round(netKg * price) }
    })
    const priceCounts = pricedRecords.reduce((counts, t) => counts.set(t.reportPrice, (counts.get(t.reportPrice) || 0) + 1), new Map())
    const purchases = pricedRecords.reduce((result, t) => {
      const total = t.reportTotal
      result.netKg += t.reportNetKg
      if (t.paymentMethod === 'transfer') result.transfer += total
      else if (t.paymentMethod === 'personal') result.personal += total
      else result.cash += total
      const sameRate = priceCounts.get(t.reportPrice) > 1
      const group = sameRate ? result.samePrice : result.differentPrice
      group.netKg += t.reportNetKg
      group.total += total
      group.ids.push(t.id)
      return result
    }, { netKg: 0, cash: 0, transfer: 0, personal: 0, samePrice: { netKg: 0, total: 0, ids: [] }, differentPrice: { netKg: 0, total: 0, ids: [] } })
    const loans = cashLoans.filter((loan) => loan.date === date).reduce((sum, loan) => sum + Number(loan.amount || 0), 0)
    const closure = dailyCash.find((item) => item.date === date)
    return { ...purchases, total: purchases.cash + purchases.transfer, allTotal: purchases.cash + purchases.transfer + purchases.personal, loans, closure }
  }, [reportKind, range, transactions, cashLoans, dailyCash, supplierMap])

  const cashDifferenceSummary = useMemo(() => {
    if (reportKind !== 'brondolan') return null
    const days = dailyCash
      .filter((item) => item.date >= range[0] && item.date <= range[1] && item.status === 'locked' && item.cashDifference !== null && item.cashDifference !== undefined && Number.isFinite(Number(item.cashDifference)))
      .sort((a, b) => a.date.localeCompare(b.date))
      .map((item) => ({ ...item, numericDifference: Number(item.cashDifference) }))
    const excess = days.reduce((total, day) => total + Math.max(0, day.numericDifference), 0)
    const shortage = days.reduce((total, day) => total + Math.max(0, -day.numericDifference), 0)
    return { days, count: days.length, excess, shortage, net: excess - shortage }
  }, [reportKind, dailyCash, range])

  const monthlyRows = useMemo(() => {
    if (reportKind !== 'brondolan' || brondolanView !== 'monthly') return []
    const byDate = new Map()
    transactions
      .filter((item) => item.status !== 'voided' && (item.kind || 'buah') === 'brondolan' && item.date >= range[0] && item.date <= range[1])
      .forEach((item) => {
        const row = byDate.get(item.date) || { date: item.date, count: 0, weight: 0, purchases: 0, loans: 0, cashDifference: null }
        const weight = Number(item.netKg ?? item.weightKg ?? 0) || 0
        row.count += 1
        row.weight += weight
        row.purchases += reportedTotal(item, supplierMap, reportKind)
        byDate.set(item.date, row)
      })
    cashLoans.filter((item) => item.date >= range[0] && item.date <= range[1]).forEach((item) => {
      const row = byDate.get(item.date) || { date: item.date, count: 0, weight: 0, purchases: 0, loans: 0, cashDifference: null }
      row.loans += Number(item.amount || 0)
      byDate.set(item.date, row)
    })
    dailyCash.filter((item) => item.date >= range[0] && item.date <= range[1] && item.status === 'locked' && item.cashDifference !== null && item.cashDifference !== undefined && Number.isFinite(Number(item.cashDifference))).forEach((item) => {
      const row = byDate.get(item.date) || { date: item.date, count: 0, weight: 0, purchases: 0, loans: 0, cashDifference: null }
      row.cashDifference = Number(item.cashDifference)
      byDate.set(item.date, row)
    })
    return [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date))
  }, [reportKind, brondolanView, transactions, cashLoans, dailyCash, range, supplierMap])

  useEffect(() => {
    setDailyDetailFilter(null)
    setShowCashDifferenceDetails(false)
    setPage(1)
  }, [range])

  const detailFilterLabels = {
    weight: 'Semua pembelian brondolan', cash: 'Pembayaran via kas kebun', transfer: 'Pembayaran via transfer',
    personal: 'Pembelian dengan talangan pribadi', loans: 'Kas keluar', samePrice: 'Pembelian dengan harga/kg yang sama',
    differentPrice: 'Pembelian dengan harga/kg berbeda', all: 'Semua catatan hari ini',
  }
  const tableRows = useMemo(() => {
    if (!dailyDetailFilter) return displayRows
    if (dailyDetailFilter === 'all' || dailyDetailFilter === 'weight') return dailyDetailFilter === 'weight' ? displayRows.filter((row) => row.type !== 'loan') : displayRows
    if (dailyDetailFilter === 'loans') return displayRows.filter((row) => row.type === 'loan')
    if (['cash', 'transfer', 'personal'].includes(dailyDetailFilter)) return displayRows.filter((row) => row.type === 'purchase' && (row.record.paymentMethod || 'cash') === dailyDetailFilter)
    if (['samePrice', 'differentPrice'].includes(dailyDetailFilter)) {
      const ids = new Set(dailyClose?.[dailyDetailFilter]?.ids || [])
      return displayRows.filter((row) => row.type === 'purchase' && ids.has(row.record.id))
    }
    return displayRows
  }, [displayRows, dailyDetailFilter, dailyClose])
  const pageCount = Math.max(1, Math.ceil(tableRows.length / PAGE_SIZE))
  const paginated = tableRows.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE)

  function selectDailyDetail(filter) {
    setDailyDetailFilter((current) => current === filter ? null : filter)
    setPage(1)
  }

  function confirmPayment() {
    if (!paymentTarget) return
    updateTransaction(paymentTarget.id, { paymentStatus: 'paid' }, currentUser.id)
    setPaymentTarget(null)
  }

  function openCashCountEdit(day) {
    setCashEditTarget(day)
    setCashEditValue(formatRupiahInput(day.countedCash))
    setCashEditError('')
  }

  function saveCashCountEdit(event) {
    event.preventDefault()
    if (!cashEditTarget) return
    const result = editDailyCashCount(cashEditTarget.date, currentUser?.id, parseRupiahInput(cashEditValue))
    if (!result.ok) {
      setCashEditError(result.message)
      return
    }
    setCashEditTarget(null)
    setCashEditValue('')
    setCashEditError('')
  }

  function openEdit(transaction) {
    setEditTarget(transaction)
    setEditForm({
      date: transaction.date,
      name: transaction.name || supplierMap[transaction.supplierId]?.name || '',
      cv: transaction.cv || CVS[0],
      paymentStatus: transaction.paymentStatus || 'paid',
      paymentMethod: transaction.paymentMethod || 'cash',
      grossKg: numberToInput(Number(transaction.grossKg ?? transaction.weightKg ?? 0)),
      netKg: numberToInput(Number(transaction.netKg ?? transaction.weightKg ?? 0)),
      pricePerKg: numberToInput(Number(transaction.pricePerKg ?? 0)),
      note: transaction.note || '',
    })
    setEditError('')
  }

  function saveEdit(event) {
    event.preventDefault()
    if (!editTarget || !editForm) return
    const grossKg = parseNumber(editForm.grossKg)
    const netKg = parseNumber(editForm.netKg)
    const pricePerKg = parseNumber(editForm.pricePerKg)
    if (!editForm.name.trim()) return setEditError('Nama penjual wajib diisi.')
    if (!editForm.date) return setEditError('Tanggal transaksi wajib diisi.')
    if (grossKg <= 0 || netKg <= 0) return setEditError('Berat kotor dan berat bersih harus lebih dari 0.')
    if (netKg > grossKg) return setEditError('Berat bersih tidak boleh lebih besar dari berat kotor.')
    if (pricePerKg <= 0) return setEditError('Harga per kg harus lebih dari 0.')
    const patch = {
      date: editForm.date,
      name: editForm.name.trim(),
      ...(reportKind === 'buah' ? { cv: editForm.cv } : {}),
      paymentStatus: editForm.paymentStatus,
      paymentMethod: editForm.paymentMethod,
      grossKg,
      netKg,
      pricePerKg,
      note: editForm.note.trim(),
    }
    // Tarif yang tersimpan di catatan mengikuti nama; bila nama diganti, tentukan ulang.
    if (reportKind === 'brondolan' && typeof editTarget.priceAdjustmentPerKg === 'number' && patch.name !== editTarget.name) {
      const supplier = Object.values(supplierMap).find((item) => item.name?.trim().toLowerCase() === patch.name.toLowerCase())
      patch.priceAdjustmentPerKg = newPurchaseAdjustment(patch.name, supplier?.priceAdjustmentPerKg)
    }
    setPendingEdit({ transaction: editTarget, patch })
  }

  function confirmEdit() {
    if (!pendingEdit) return
    const result = editTransaction(pendingEdit.transaction.id, pendingEdit.patch, currentUser.id)
    if (!result?.ok) return setEditError(result?.message || 'Perubahan tidak berhasil disimpan.')
    setPendingEdit(null)
    setEditTarget(null)
    setEditForm(null)
    setEditError('')
  }

  function openLoanEdit(loan) {
    setLoanEditTarget(loan)
    setLoanEditForm({ date: loan.date, name: loan.name || '', amount: String(loan.amount ?? ''), reason: loan.reason || '' })
    setLoanEditError('')
  }

  function saveLoanEdit(event) {
    event.preventDefault()
    if (!loanEditTarget || !loanEditForm) return
    setPendingLoanEdit({ loan: loanEditTarget, patch: loanEditForm })
  }

  function confirmLoanEdit() {
    if (!pendingLoanEdit) return
    const result = editCashLoan(pendingLoanEdit.loan.id, pendingLoanEdit.patch, currentUser.id)
    if (!result?.ok) return setLoanEditError(result?.message || 'Perubahan pinjaman gagal disimpan.')
    setPendingLoanEdit(null)
    setLoanEditTarget(null)
    setLoanEditForm(null)
    setLoanEditError('')
  }

  function confirmDelete() {
    if (!deleteTarget) return
    const result = deleteTarget.type === 'loan'
      ? deleteCashLoan(deleteTarget.record.id, currentUser.id)
      : deleteTransaction(deleteTarget.record.id, currentUser.id)
    if (!result?.ok) return setDeleteError(result?.message || 'Data gagal dihapus.')
    setDeleteTarget(null)
    setDeleteError('')
  }

  function downloadSelectedExport() {
    const selectedRange = exportRange
    if (!selectedRange[0] || !selectedRange[1] || selectedRange[0] > selectedRange[1]) return
    const purchaseRows = transactions
      .filter((t) => t.status !== 'voided' && (t.kind || 'buah') === reportKind && t.date >= selectedRange[0] && t.date <= selectedRange[1] && (paymentStatus === 'all' || (t.paymentStatus || 'paid') === paymentStatus) && (reportKind === 'brondolan' || cvFilter === 'all' || (cvFilter === 'unassigned' ? !t.cv : t.cv === cvFilter)))
      .sort((a, b) => a.date.localeCompare(b.date) || String(a.time || '').localeCompare(String(b.time || '')))
      .map((record) => ({ type: 'purchase', record }))
    const loanRows = reportKind === 'brondolan'
      ? cashLoans.filter((loan) => loan.date >= selectedRange[0] && loan.date <= selectedRange[1]).map((record) => ({ type: 'loan', record }))
      : []
    const rows = [...purchaseRows, ...loanRows].sort((a, b) => a.record.date.localeCompare(b.record.date) || String(a.record.createdAt || a.record.time || '').localeCompare(String(b.record.createdAt || b.record.time || '')))
    const cashDifferenceDays = reportKind === 'brondolan' ? dailyCash
      .filter((item) => item.date >= selectedRange[0] && item.date <= selectedRange[1] && item.status === 'locked' && item.cashDifference !== null && item.cashDifference !== undefined && Number.isFinite(Number(item.cashDifference)))
      .sort((a, b) => a.date.localeCompare(b.date)) : []
    if (exportFormat === 'csv') downloadCsv(rows, reportKind, selectedRange, supplierMap, cashDifferenceDays)
    else downloadPdf(rows, supplierMap, selectedRange, reportKind, cashDifferenceDays)
    setShowExportOptions(false)
  }

  function applyReportMonth(month) {
    if (!month) return
    const [year, monthNumber] = month.split('-').map(Number)
    const start = `${month}-01`
    const end = toDateKey(new Date(year, monthNumber, 0))
    setReportMonth(month)
    setRange([start, end])
    setActiveQuick(null)
    setPage(1)
  }

  function shiftReportMonth(amount) {
    const [year, month] = reportMonth.split('-').map(Number)
    const shifted = new Date(year, month - 1 + amount, 1)
    applyReportMonth(`${shifted.getFullYear()}-${String(shifted.getMonth() + 1).padStart(2, '0')}`)
  }

  function selectReportView(view) {
    setBrondolanView(view)
    setDailyDetailFilter(null)
    setPage(1)
    if (view === 'monthly') applyReportMonth(range[0].slice(0, 7))
    else {
      const date = todayKey()
      setRange([date, date])
      setActiveQuick('Hari ini')
    }
  }

  function selectQuickRange(label) {
    if (reportKind === 'brondolan') setBrondolanView('daily')
    setActiveQuick(label)
    setRange(computeQuickRange(label))
    setPage(1)
  }

  function selectAllCashClosures() {
    const dates = dailyCash
      .filter((item) => item.status === 'locked' && item.cashDifference !== null && item.cashDifference !== undefined && Number.isFinite(Number(item.cashDifference)))
      .map((item) => item.date)
      .filter(Boolean)
      .sort()
    if (!dates.length) return
    setActiveQuick('Penutupan kas')
    setRange([dates[0], dates[dates.length - 1]])
    setPage(1)
  }

  async function copyRecap(text) {
    try {
      await navigator.clipboard.writeText(text)
      return true
    } catch {
      return false
    }
  }

  async function openRecap() {
    const result = buildDailyRecap({ date: range[0], transactions, supplierMap, cash: getCashSummary(range[0]), closure: dailyClose.closure })
    setRecap({ ...result, copied: await copyRecap(result.text) })
  }

  function shiftReportDay(amount) {
    const current = range[0] === range[1] ? range[0] : range[1]
    const next = toDateKey(addDays(parseDateKey(current), amount))
    setRange([next, next])
    setBrondolanView('daily')
    setActiveQuick(next === todayKey() ? 'Hari ini' : null)
    setPage(1)
  }

  return (
    <div className="max-w-6xl mx-auto px-4 md:px-8 py-6 md:py-10">
      <div className="flex flex-wrap items-end justify-between gap-4 mb-6">
        <div>
          <h1 className="text-2xl font-display">Laporan {reportKind === 'brondolan' ? 'Brondolan' : 'Buah'}</h1>
          <p className="text-sm text-ink-500 mt-1">
            {formatShortDate(range[0])} — {formatShortDate(range[1])}
          </p>
          {reportKind === 'brondolan' && <p className="mt-1 text-xs text-ink-500">Pinjaman kas tampil di tabel sebagai kas keluar; ringkasan total pembelian hanya menghitung brondolan.</p>}
        </div>
        <div className="flex flex-wrap gap-2">
          {dailyClose && <button type="button" className="btn-ghost" onClick={openRecap}><Copy size={16} /> Salin rekapan</button>}
          <button className="btn-primary" onClick={() => { setExportRange(range); setShowExportOptions(true) }}>
            <Download size={16} /> Unduh laporan
          </button>
        </div>
      </div>

      <div className="card p-5 mb-6">
        {reportKind === 'brondolan' && <div className="mb-4 grid gap-3">
          <div className="grid grid-cols-2 gap-2 rounded-xl border border-plantation-900/10 bg-paper-50 p-1" role="tablist" aria-label="Tampilan laporan brondolan">
            {[['daily', 'Per hari'], ['monthly', 'Per bulan']].map(([view, label]) => <button key={view} type="button" role="tab" aria-selected={brondolanView === view} onClick={() => selectReportView(view)} className={`rounded-lg px-3 py-2 text-sm font-semibold transition ${brondolanView === view ? 'bg-plantation-900 text-paper-50 shadow-sm' : 'text-ink-600 hover:bg-white'}`}>{label}</button>)}
          </div>
          {brondolanView === 'monthly' ? <div className="flex flex-wrap items-end justify-between gap-3 rounded-xl border border-plantation-900/10 bg-plantation-50/60 p-3">
            <div className="flex items-end gap-2"><button type="button" className="btn-ghost !rounded-full !px-3 !py-2" onClick={() => shiftReportMonth(-1)} aria-label="Bulan sebelumnya"><ChevronLeft size={18} /></button><label className="block"><span className="label">Bulan laporan</span><input type="month" className="input min-w-44" value={reportMonth} onChange={(event) => applyReportMonth(event.target.value)} /></label><button type="button" className="btn-ghost !rounded-full !px-3 !py-2" onClick={() => shiftReportMonth(1)} aria-label="Bulan berikutnya"><ChevronRight size={18} /></button></div>
            <div className="flex items-end gap-2"><label className="block"><span className="label">Tandai selisih besar mulai</span><input type="number" min="0" step="1000" className="input !w-44" value={largeDifferenceLimit} disabled={currentUser?.role !== 'owner'} onChange={(event) => { const value = Number(event.target.value); setLargeDifferenceLimit(value); window.localStorage.setItem('kebunkas_large_cash_difference_limit', String(value)) }} /></label><span className="pb-2 text-xs text-ink-500">Rp</span></div>
          </div> : <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-plantation-900/10 bg-plantation-50/60 p-3">
          <div><p className="text-xs font-medium text-ink-500">Lihat laporan per hari</p><p className="mt-0.5 font-display text-base text-plantation-950">{range[0] === range[1] ? formatShortDate(range[0]) : `${formatShortDate(range[0])} — ${formatShortDate(range[1])}`}</p></div>
          <div className="flex items-center gap-2"><button type="button" className="btn-ghost !rounded-full !px-3 !py-2" onClick={() => shiftReportDay(-1)} aria-label="Hari sebelumnya"><ChevronLeft size={18} /><span className="hidden sm:inline">Hari sebelumnya</span></button><button type="button" className="btn-ghost !rounded-full !px-3 !py-2" onClick={() => selectQuickRange('Hari ini')}>Hari ini</button><button type="button" className="btn-ghost !rounded-full !px-3 !py-2" onClick={() => shiftReportDay(1)} aria-label="Hari berikutnya"><span className="hidden sm:inline">Hari berikutnya</span><ChevronRight size={18} /></button></div>
          </div>}
        </div>}
        {!(reportKind === 'brondolan' && brondolanView === 'monthly') && <div className="mb-4 flex flex-wrap gap-2">
          {(reportKind === 'brondolan' ? ['Hari ini'] : QUICK_RANGES).map((label) => (
            <button
              key={label}
              onClick={() => selectQuickRange(label)}
              className={`rounded-full px-3.5 py-1.5 text-xs font-medium border transition-colors ${
                activeQuick === label
                  ? 'bg-plantation-900 text-paper-50 border-plantation-900'
                  : 'border-ink-900/15 text-ink-700 hover:bg-paper-100'
              }`}
            >
              {label}
            </button>
          ))}
          {reportKind === 'brondolan' && <button
            type="button"
            onClick={selectAllCashClosures}
            disabled={!dailyCash.some((item) => item.status === 'locked' && item.cashDifference !== null && item.cashDifference !== undefined && Number.isFinite(Number(item.cashDifference)))}
            className={`rounded-full px-3.5 py-1.5 text-xs font-medium border transition-colors disabled:cursor-not-allowed disabled:opacity-45 ${activeQuick === 'Penutupan kas' ? 'bg-plantation-900 text-paper-50 border-plantation-900' : 'border-ink-900/15 text-ink-700 hover:bg-paper-100'}`}
          >Semua penutupan kas</button>}
        </div>}

        {!(reportKind === 'brondolan' && brondolanView === 'monthly') && <div className={`grid grid-cols-1 items-end gap-3 sm:grid-cols-2 ${reportKind === 'brondolan' ? 'lg:grid-cols-3' : 'lg:grid-cols-4'}`}>
          <div>
            <label className="label">Dari tanggal</label>
            <input
              type="date"
              className="input"
              value={range[0]}
              onChange={(e) => {
                setActiveQuick(null)
                setRange([e.target.value, range[1]])
                setPage(1)
              }}
            />
          </div>
          {reportKind === 'buah' && <div>
            <label className="label">CV</label>
            <select className="input" value={cvFilter} onChange={(e) => { setCvFilter(e.target.value); setPage(1) }}>
              <option value="all">Semua CV</option><option value="unassigned">CV belum tercatat</option>
              {CVS.map((cv) => <option key={cv} value={cv}>{cv}</option>)}
            </select>
          </div>}
          <div>
            <label className="label">Sampai tanggal</label>
            <input
              type="date"
              className="input"
              value={range[1]}
              onChange={(e) => {
                setActiveQuick(null)
                setRange([range[0], e.target.value])
                setPage(1)
              }}
            />
          </div>
          <div>
            <label className="label">Status pembayaran</label>
            <select className="input" value={paymentStatus} onChange={(e) => { setPaymentStatus(e.target.value); setPage(1) }}>
              <option value="all">Semua status</option>
              <option value="paid">Sudah bayar</option>
              <option value="unpaid">Belum bayar</option>
            </select>
          </div>
        </div>}
      </div>

      <div className="mb-6 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <StatCard label="Jumlah transaksi" value={summary.count.toLocaleString('id-ID')} delay={0} />
        <StatCard label="Total berat bersih" value={`${summary.totalWeight.toLocaleString('id-ID')} kg`} delay={100} />
        <StatCard label="Total pembelian" value={formatRupiah(summary.totalValue)} tone="gold" delay={200} />
        <StatCard label="Total berat kotor" value={`${summary.totalGrossWeight.toLocaleString('id-ID')} kg`} delay={300} />
      </div>

      {dailyClose && <section className="mb-6 overflow-hidden rounded-2xl border border-plantation-900/10 bg-white shadow-soft">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-ink-900/8 bg-gradient-to-r from-plantation-50 to-white px-5 py-4">
          <div className="flex items-start gap-3"><span className="cash-summary-icon"><Wallet size={17} /></span><div><h2 className="font-display text-lg text-plantation-950">Rekap harian brondolan</h2><p className="mt-0.5 text-xs text-ink-500">Perhitungan memakai berat bersih × harga/kg pada setiap catatan. Harmini dihitung dengan tambahan Rp10/kg.</p><p className="mt-1 text-[11px] text-ink-500">Pilih kartu untuk melihat catatan pembentuk nilainya di tabel bawah.</p></div></div>
          {dailyClose.closure?.status === 'locked' ? <span className="rounded-full bg-plantation-700/10 px-3 py-1 text-xs font-semibold text-plantation-800">Kas ditutup</span> : <span className="rounded-full bg-gold-400/15 px-3 py-1 text-xs font-semibold text-gold-700">Kas belum ditutup</span>}
        </div>
        <div className={`grid gap-px bg-ink-900/8 sm:grid-cols-2 ${dailyClose.personal > 0 ? 'sm:[&>*:first-child]:col-span-2 lg:grid-cols-5 lg:[&>*:first-child]:col-span-1' : 'lg:grid-cols-4'}`}>
          <CloseMetric label="Total berat bersih" value={`${dailyClose.netKg.toLocaleString('id-ID')} kg`} hint="Semua catatan pembelian" active={dailyDetailFilter === 'weight'} onClick={() => selectDailyDetail('weight')} />
          <CloseMetric label="Pembayaran via kas kebun" value={formatRupiah(dailyClose.cash)} tone="green" hint="Klik untuk melihat catatan kas" active={dailyDetailFilter === 'cash'} onClick={() => selectDailyDetail('cash')} />
          <CloseMetric label="Pembayaran via transfer" value={formatRupiah(dailyClose.transfer)} tone="blue" hint="Klik untuk melihat catatan transfer" active={dailyDetailFilter === 'transfer'} onClick={() => selectDailyDetail('transfer')} />
          {dailyClose.personal > 0 && <CloseMetric label="Talangan pribadi" value={formatRupiah(dailyClose.personal)} hint="Klik untuk melihat catatan talangan" active={dailyDetailFilter === 'personal'} onClick={() => selectDailyDetail('personal')} />}
          <CloseMetric label="Kas keluar (dipisah)" value={formatRupiah(dailyClose.loans)} tone="gold" hint="Klik untuk melihat catatan kas keluar" active={dailyDetailFilter === 'loans'} onClick={() => selectDailyDetail('loans')} />
        </div>
        <div className="grid gap-3 border-t border-ink-900/8 bg-paper-50/70 p-4 sm:grid-cols-2">
          <CloseBalance label="Sisa menurut sistem" value={dailyClose.closure?.systemCashAtClose} onClick={() => selectDailyDetail('all')} active={dailyDetailFilter === 'all'} />
          <CloseBalance label="Uang fisik dihitung admin" value={dailyClose.closure?.countedCash} onClick={() => selectDailyDetail('all')} active={dailyDetailFilter === 'all'} />
        </div>
        <StoneCorrectionNote day={dailyClose.closure} className="px-5 pb-4" />
        {dailyClose.closure?.status === 'locked' && dailyClose.closure?.countedCash === undefined && <p className="px-5 pb-4 text-xs text-ink-500">Kas ini ditutup sebelum pencatatan jumlah uang fisik tersedia.</p>}
      </section>}

      {cashDifferenceSummary && <section className="mb-6 overflow-hidden rounded-2xl border border-plantation-900/10 bg-white shadow-soft">
        <div className="border-b border-ink-900/8 bg-gradient-to-r from-plantation-50 to-white px-5 py-4">
          <h2 className="font-display text-lg text-plantation-950">Rekap selisih kas admin</h2>
          <p className="mt-1 text-xs text-ink-500">Berdasarkan penutupan kas pada {formatShortDate(range[0])} — {formatShortDate(range[1])}. Selisih dihitung dari uang fisik admin dikurangi sisa menurut sistem.</p>
        </div>
        <button type="button" aria-expanded={showCashDifferenceDetails} onClick={() => setShowCashDifferenceDetails((open) => !open)} className="group grid w-full gap-4 p-5 text-left transition-colors hover:bg-plantation-50/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-plantation-700 sm:grid-cols-[1.1fr_repeat(3,1fr)] sm:items-center">
          <div><span className="block text-xs text-ink-500">Hari kas ditutup dengan selisih tercatat</span><span className="mt-1 block font-display text-2xl text-plantation-950">{cashDifferenceSummary.count.toLocaleString('id-ID')} hari</span><span className="mt-1 block text-xs text-plantation-700 group-hover:underline">{showCashDifferenceDetails ? 'Tutup rincian' : 'Klik untuk melihat rincian per tanggal'}</span></div>
          <DifferenceValue label="Total kelebihan" value={cashDifferenceSummary.excess} tone="green" />
          <DifferenceValue label="Total kekurangan" value={cashDifferenceSummary.shortage} tone="red" />
          <DifferenceValue label="Selisih bersih" value={cashDifferenceSummary.net} signed tone={cashDifferenceSummary.net < 0 ? 'red' : 'green'} />
        </button>
        {showCashDifferenceDetails && <div className="border-t border-ink-900/8">
          {cashDifferenceSummary.count === 0 ? <p className="px-5 py-8 text-center text-sm text-ink-500">Belum ada penutupan kas dengan selisih tercatat pada rentang tanggal ini.</p> : <>
            <div className="px-5 py-3 text-xs leading-relaxed text-ink-500">Total bersih adalah total kelebihan dikurangi total kekurangan. Tabel mempertahankan angka tiap hari agar selisih antarhari tidak saling menyamarkan.</div>
            <div className="overflow-x-auto"><table className="w-full"><thead><tr><th className="table-head">Tanggal</th><th className="table-head text-right">Sisa menurut sistem</th><th className="table-head text-right">Uang fisik admin</th><th className="table-head text-right">Selisih kas</th><th className="table-head">Keterangan</th>{currentUser?.role === 'owner' && <th className="table-head text-right">Aksi</th>}</tr></thead><tbody>{cashDifferenceSummary.days.map((day) => <tr key={day.id || day.date}><td className="table-cell">{formatShortDate(day.date)}</td><td className="table-cell text-right">{formatRupiah(day.systemCashAtClose)}</td><td className="table-cell text-right">{formatRupiah(day.countedCash)}</td><td className={`table-cell text-right font-semibold ${day.numericDifference < 0 ? 'text-red-700' : day.numericDifference > 0 ? 'text-plantation-700' : 'text-ink-700'}`}>{formatSignedRupiah(day.numericDifference)}</td><td className="table-cell text-ink-500">{day.numericDifference < 0 ? 'Uang fisik kurang dari saldo sistem' : day.numericDifference > 0 ? 'Uang fisik lebih dari saldo sistem' : 'Uang fisik sesuai saldo sistem'}<StoneCorrectionNote day={day} className="mt-1" /></td>{currentUser?.role === 'owner' && <td className="table-cell text-right"><button type="button" onClick={() => openCashCountEdit(day)} className="inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold text-plantation-800 transition hover:bg-plantation-50" aria-label={`Koreksi hitungan kas ${formatShortDate(day.date)}`}><Pencil size={14} /> Koreksi</button></td>}</tr>)}</tbody><tfoot><tr className="bg-paper-100"><td className="table-cell font-semibold">Total · {cashDifferenceSummary.count} hari</td><td className="table-cell" colSpan="2"><span className="text-xs text-ink-500">Kelebihan {formatRupiah(cashDifferenceSummary.excess)} · Kekurangan {formatRupiah(cashDifferenceSummary.shortage)}</span></td><td className="table-cell text-right font-semibold">{formatSignedRupiah(cashDifferenceSummary.net)}</td><td className="table-cell text-xs text-ink-500" colSpan={currentUser?.role === 'owner' ? 2 : 1}>Selisih bersih seluruh hari</td></tr></tfoot></table></div>
          </>}
        </div>}
      </section>}

      <div className="card overflow-hidden">
        {reportKind === 'brondolan' && brondolanView === 'monthly' ? <div className="table-scroll overflow-x-auto"><table className="w-full min-w-[720px]"><thead><tr><th className="table-head">Tanggal</th><th className="table-head text-right">Jumlah catatan</th><th className="table-head text-right">Berat bersih</th><th className="table-head text-right">Total pembelian</th><th className="table-head text-right">Kas keluar</th><th className="table-head text-right">Selisih kas</th><th className="table-head">Aksi</th></tr></thead><tbody>{monthlyRows.length ? monthlyRows.map((item) => <tr key={item.date}><td className="table-cell font-medium">{formatShortDate(item.date)}</td><td className="table-cell text-right">{item.count.toLocaleString('id-ID')}</td><td className="table-cell text-right">{item.weight.toLocaleString('id-ID')} kg</td><td className="table-cell text-right">{formatRupiah(item.purchases)}</td><td className="table-cell text-right">{formatRupiah(item.loans)}</td><td className={`table-cell text-right font-semibold ${item.cashDifference < 0 ? 'text-red-700' : item.cashDifference > 0 ? 'text-plantation-700' : 'text-ink-500'}`}>{item.cashDifference === null ? 'Belum ada data selisih' : <span className={Math.abs(item.cashDifference) >= largeDifferenceLimit ? 'rounded-full bg-red-50 px-2 py-1 text-red-700' : ''}>{formatSignedRupiah(item.cashDifference)}</span>}</td><td className="table-cell"><button type="button" className="btn-ghost !min-h-8 !px-3 !py-1.5 text-xs" onClick={() => { setBrondolanView('daily'); setRange([item.date, item.date]); setActiveQuick(item.date === todayKey() ? 'Hari ini' : null); setDailyDetailFilter(null); setPage(1) }}>Lihat hari</button></td></tr>) : <tr><td colSpan={7} className="table-cell py-8 text-center text-sm text-ink-500">Belum ada catatan pada bulan ini.</td></tr>}</tbody></table></div> : <>
        {dailyDetailFilter && <div className="flex flex-wrap items-center justify-between gap-3 border-b border-ink-900/8 bg-plantation-50/70 px-5 py-3"><div><p className="text-sm font-semibold text-plantation-950">{detailFilterLabels[dailyDetailFilter]}</p><p className="mt-0.5 text-xs text-ink-500">{tableRows.length} catatan masuk ke perhitungan kartu ini.</p></div><button type="button" className="btn-ghost !px-3 !py-1.5 text-xs" onClick={() => { setDailyDetailFilter(null); setPage(1) }}>Tampilkan semua</button></div>}
        <div className="grid gap-3 p-3 md:hidden">{paginated.map(({ type, record: item }) => <article key={`${type}-${item.id}`} className="rounded-xl border border-ink-900/10 bg-white p-4"><div className="flex items-start justify-between gap-3"><div className="min-w-0"><p className="truncate font-semibold text-ink-900">{item.name || supplierMap[item.supplierId]?.name || 'Tidak dicatat'}</p><p className="mt-1 text-xs text-ink-500">{formatShortDate(item.date)} · {type === 'loan' ? cashOutCategory(item) : item.time || 'Tidak dicatat'}</p></div><span className="rounded-full bg-plantation-700/10 px-2 py-1 text-xs text-plantation-800">{type === 'loan' ? 'Kas keluar' : item.paymentStatus === 'unpaid' ? 'Belum bayar' : 'Sudah bayar'}</span></div><div className="mt-3 grid grid-cols-2 gap-2 border-t border-ink-900/8 pt-3 text-xs"><div><span className="block text-ink-500">Berat bersih</span><b className="mt-1 block text-sm">{type === 'loan' ? '—' : `${Number(item.netKg ?? item.weightKg ?? 0).toLocaleString('id-ID')} kg`}</b>{reportKind === 'brondolan' && type !== 'loan' && <span className="mt-0.5 block text-ink-500">Potongan {deductionPercentLabel(item)}</span>}</div><div><span className="block text-ink-500">Total</span><b className="mt-1 block text-sm text-plantation-900">{formatRupiah(type === 'loan' ? item.amount : reportedTotal(item, supplierMap, reportKind))}</b></div></div></article>)}{tableRows.length === 0 && <p className="px-4 py-8 text-center text-sm text-ink-500">Tidak ada transaksi pada rentang ini.</p>}</div>
        <div className="table-scroll hidden md:block">
          <table className="dense-table w-full">
            <thead>
              <tr>
                <th className="table-head">No.</th>
                {reportKind === 'buah' && <><th className="table-head">Tanggal</th><th className="table-head">CV</th></>}
                <th className="table-head">Nama</th>
                <th className="table-head">Status</th>
                <th className="table-head">Metode pembayaran</th>
                <th className="table-head">Berat kotor</th>
                {reportKind === 'brondolan' && <th className="table-head">Potongan</th>}
                <th className="table-head">Berat bersih</th>
                <th className="table-head">Harga/kg bersih</th>
                <th className="table-head">Total</th>
                <th className="table-head">Catatan</th>
                {currentUser?.role === 'owner' && <th className="table-head">Aksi</th>}
              </tr>
            </thead>
            <tbody>
              {tableRows.length === 0 ? (
                <tr>
                  <td colSpan={(reportKind === 'buah' ? 11 : 10) + (currentUser?.role === 'owner' ? 1 : 0)} className="table-cell text-center text-ink-500 py-10">
                    Tidak ada transaksi pada rentang ini.
                  </td>
                </tr>
              ) : (
                paginated.map(({ type, record: t }, index) => (
                  <tr key={`${type}-${t.id}`} className={type === 'loan' ? 'bg-gold-400/5' : ''}>
                    <td className="table-cell text-ink-500">{(page - 1) * PAGE_SIZE + index + 1}</td>
                    {reportKind === 'buah' && <><td className="table-cell">{formatShortDate(t.date)}</td><td className="table-cell font-medium">{t.cv || 'Belum dipilih'}</td></>}
                    <td className="table-cell">{t.name || supplierMap[t.supplierId]?.name || '—'}{reportKind === 'brondolan' && <span className="mt-1 block text-xs text-ink-500">{formatShortDate(t.date)} · {type === 'loan' ? cashOutCategory(t) : 'Brondolan'}</span>}</td>
                    <td className="table-cell">{type === 'loan' ? '—' : <PaymentBadge status={t.paymentStatus || 'paid'} onConfirm={() => setPaymentTarget(t)} />}</td>
                    <td className="table-cell">{type === 'loan' ? 'Bayar Kas' : t.paymentMethod === 'transfer' ? 'Transfer' : t.paymentMethod === 'personal' ? 'Talangan pribadi' : 'Kas Kebun'}</td>
                    <td className="table-cell">{type === 'loan' ? '—' : `${Number(t.grossKg ?? t.weightKg ?? 0).toLocaleString('id-ID')} kg`}</td>
                    {reportKind === 'brondolan' && <td className="table-cell">{type === 'loan' ? '—' : deductionPercentLabel(t)}</td>}
                    <td className="table-cell">{type === 'loan' ? '—' : `${Number(t.netKg ?? t.weightKg ?? 0).toLocaleString('id-ID')} kg`}</td>
                    <td className="table-cell">{type === 'loan' ? '—' : formatRupiah(reportedPricePerKg(t, supplierMap, reportKind))}</td>
                    <td className={`table-cell font-medium ${type === 'loan' ? 'text-gold-700' : ''}`}>{type === 'loan' && <span className="mb-1 block text-xs font-normal text-ink-500">{cashOutCategory(t)}</span>}{formatRupiah(type === 'loan' ? t.amount : reportedTotal(t, supplierMap, reportKind))}</td>
                    <td className="table-cell text-ink-500">{type === 'loan' ? <>{t.relatedDate && <span className="mb-1 block text-xs">Tanggal terkait: {formatShortDate(t.relatedDate)}</span>}{t.reason || '—'}</> : t.note || '—'}</td>
                    {currentUser?.role === 'owner' && <td className="table-cell"><div className="flex items-center gap-1">{type === 'loan' ? <button type="button" onClick={() => openLoanEdit(t)} className="rounded-md p-2 text-ink-500 transition hover:bg-plantation-700/10 hover:text-plantation-800" title="Edit pinjaman" aria-label={`Edit pinjaman ${t.name || ''}`}><Pencil size={16} /></button> : <button type="button" onClick={() => openEdit(t)} className="rounded-md p-2 text-ink-500 transition hover:bg-plantation-700/10 hover:text-plantation-800" title="Edit catatan" aria-label={`Edit catatan ${t.name || 'transaksi'}`}><Pencil size={16} /></button>}<button type="button" onClick={() => { setDeleteTarget({ type, record: t }); setDeleteError('') }} className="rounded-md p-2 text-ink-500 transition hover:bg-red-50 hover:text-red-700" title={type === 'loan' ? 'Hapus pinjaman kas' : 'Hapus pembelian'} aria-label={`Hapus ${type === 'loan' ? 'pinjaman' : 'pembelian'} ${t.name || ''}`}><Trash2 size={16} /></button></div></td>}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        {tableRows.length > PAGE_SIZE && <Pagination page={page} pages={pageCount} setPage={setPage} />}
        </>}
      </div>
      {brondolanProfit && <section className="mb-6 mt-6 overflow-hidden rounded-2xl border border-plantation-900/10 bg-white shadow-soft">
        <div className="border-b border-ink-900/8 bg-gradient-to-r from-plantation-50 to-white px-5 py-4">
          <h2 className="font-display text-lg text-plantation-950">Perhitungan keuntungan brondolan</h2>
          <p className="mt-1 text-xs text-ink-500">Tanggal {formatShortDate(range[0])} · (Kojek)/(Armini): berat bersih × 20 · lainnya: berat bersih × 30</p>
        </div>
        <div className="table-scroll overflow-x-auto">
          <table className="w-full min-w-[620px]">
            <thead><tr><th className="table-head">Nama</th><th className="table-head text-right">Berat bersih</th><th className="table-head text-right">Pengali</th><th className="table-head text-right">Hasil hitung</th></tr></thead>
            <tbody>
              {brondolanProfit.rows.length ? brondolanProfit.rows.map(({ record, name, netKg, multiplier, amount }) => <tr key={record.id}>
                <td className="table-cell font-medium">{name}</td><td className="table-cell text-right">{netKg.toLocaleString('id-ID')} kg</td><td className="table-cell text-right">× {multiplier}</td><td className="table-cell text-right font-medium">{formatRupiah(amount)}</td>
              </tr>) : <tr><td colSpan={4} className="table-cell py-6 text-center text-sm text-ink-500">Belum ada catatan brondolan pada tanggal ini.</td></tr>}
            </tbody>
          </table>
        </div>
        <div className="grid gap-2 bg-paper-50 p-5 sm:grid-cols-2 lg:grid-cols-4">
          <ProfitLine label="Total hasil sebelum potongan" value={formatRupiah(brondolanProfit.gross)} />
          <ProfitLine label="Potongan 10%" value={`− ${formatRupiah(brondolanProfit.deduction)}`} />
          <ProfitLine label="Hasil setelah potongan" value={formatRupiah(brondolanProfit.afterDeduction)} />
          <ProfitLine label="Keuntungan akhir ÷ 2" value={formatRupiah(brondolanProfit.final)} highlight />
        </div>
      </section>}

      <Modal open={!!cashEditTarget} onClose={() => { setCashEditTarget(null); setCashEditValue(''); setCashEditError('') }} title="Koreksi hitungan kas admin">
        {cashEditTarget && <form onSubmit={saveCashCountEdit} className="space-y-4">
          <p className="text-sm leading-relaxed text-ink-600">Koreksi uang fisik yang dicatat admin untuk <b>{formatShortDate(cashEditTarget.date)}</b>. Sisa menurut sistem tetap, sedangkan selisih kas dan rekap total akan dihitung ulang.</p>
          <div className="rounded-xl bg-paper-100 p-4 text-sm"><div className="flex justify-between gap-3"><span className="text-ink-500">Sisa menurut sistem</span><b>{formatRupiah(cashEditTarget.systemCashAtClose)}</b></div><div className="mt-2 flex justify-between gap-3"><span className="text-ink-500">Hitungan fisik sebelumnya</span><b>{formatRupiah(cashEditTarget.countedCash)}</b></div></div>
          <Field label="Uang fisik admin yang benar (Rp)"><input inputMode="numeric" autoFocus required className="input" value={cashEditValue} onChange={(event) => { setCashEditValue(formatRupiahInput(event.target.value)); setCashEditError('') }} placeholder="Contoh: 25.115.000" /></Field>
          {cashEditError && <p role="alert" className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">{cashEditError}</p>}
          <div className="flex justify-end gap-3"><button type="button" className="btn-ghost" onClick={() => { setCashEditTarget(null); setCashEditValue(''); setCashEditError('') }}>Batal</button><button type="submit" className="btn-primary"><Save size={16} /> Simpan koreksi</button></div>
        </form>}
      </Modal>
      <Modal open={!!paymentTarget} onClose={() => setPaymentTarget(null)} title="Konfirmasi pembayaran">
        <div className="space-y-4">
          <p className="text-sm leading-relaxed text-ink-700">Apakah pembelian dari <b>{paymentTarget?.name || supplierMap[paymentTarget?.supplierId]?.name || 'pemasok ini'}</b> sebesar <b>{formatRupiah(paymentTarget?.total)}</b> sudah dibayar?</p>
          <div className="flex justify-end gap-3"><button type="button" className="btn-ghost" onClick={() => setPaymentTarget(null)}>Cancel</button><button type="button" className="btn-primary" onClick={confirmPayment}><CheckCircle2 size={16} /> Sudah dibayar</button></div>
        </div>
      </Modal>
      <Modal open={!!editTarget && !pendingEdit} onClose={() => { setEditTarget(null); setEditForm(null); setEditError('') }} title="Edit catatan pembelian">
        {editForm && <form onSubmit={saveEdit} className="space-y-4">
          <p className="text-sm text-ink-600">Perubahan hanya dapat disimpan oleh owner. Total akan dihitung ulang dari berat bersih × harga/kg.</p>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Tanggal"><input type="date" max={todayKey()} className="input" value={editForm.date} onChange={(event) => setEditForm({ ...editForm, date: event.target.value })} /></Field>
            <Field label="Nama penjual"><input className="input" value={editForm.name} onChange={(event) => setEditForm({ ...editForm, name: event.target.value })} /></Field>
            {reportKind === 'buah' && <Field label="CV"><select className="input" value={editForm.cv} onChange={(event) => setEditForm({ ...editForm, cv: event.target.value })}><option value="">Belum dipilih</option>{CVS.map((cv) => <option key={cv}>{cv}</option>)}</select></Field>}
            <Field label="Status pembayaran"><select className="input" value={editForm.paymentStatus} onChange={(event) => setEditForm({ ...editForm, paymentStatus: event.target.value })}><option value="paid">Sudah bayar</option><option value="unpaid">Belum bayar</option></select></Field>
            <Field label="Metode pembayaran"><select className="input" value={editForm.paymentMethod} onChange={(event) => setEditForm({ ...editForm, paymentMethod: event.target.value })}><option value="cash">Kas Kebun</option><option value="transfer">Transfer</option><option value="personal">Talangan pribadi</option></select></Field>
            <Field label="Berat kotor (kg)"><input type="text" inputMode="decimal" className="input" value={editForm.grossKg} onChange={(event) => setEditForm({ ...editForm, grossKg: formatKgInput(event.target.value) })} /></Field>
            <Field label="Berat bersih (kg)"><input type="text" inputMode="decimal" className="input" value={editForm.netKg} onChange={(event) => setEditForm({ ...editForm, netKg: formatKgInput(event.target.value) })} /></Field>
            <Field label="Harga per kg bersih (Rp)"><input type="text" inputMode="decimal" className="input" value={editForm.pricePerKg} onChange={(event) => setEditForm({ ...editForm, pricePerKg: formatKgInput(event.target.value) })} /></Field>
            <Field label="Catatan"><input className="input" value={editForm.note} onChange={(event) => setEditForm({ ...editForm, note: event.target.value })} /></Field>
          </div>
          {editError && <p role="alert" className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">{editError}</p>}
          <div className="flex justify-end gap-3"><button type="button" className="btn-ghost" onClick={() => { setEditTarget(null); setEditForm(null); setEditError('') }}>Batal</button><button type="submit" className="btn-primary"><Save size={16} /> Simpan perubahan</button></div>
        </form>}
      </Modal>
      <Modal open={!!pendingEdit} onClose={() => setPendingEdit(null)} title="Konfirmasi perubahan pembelian">
        {pendingEdit && <div className="space-y-4"><p className="text-sm leading-relaxed text-ink-700">Periksa perubahan catatan <b>{pendingEdit.transaction.name || '—'}</b>.</p><div className="grid grid-cols-2 gap-3 rounded-xl border border-ink-900/10 bg-paper-50 p-4 text-sm"><div><p className="text-xs text-ink-500">Tanggal sebelumnya</p><b>{formatShortDate(pendingEdit.transaction.date)}</b></div><div><p className="text-xs text-ink-500">Tanggal baru</p><b>{formatShortDate(pendingEdit.patch.date)}</b></div><div><p className="text-xs text-ink-500">Nominal sebelumnya</p><b>{formatRupiah(reportedPurchaseTotal(pendingEdit.transaction, supplierMap, reportKind))}</b></div><div><p className="text-xs text-ink-500">Nominal baru</p><b>{formatRupiah(reportedPurchaseTotal({ ...pendingEdit.transaction, ...pendingEdit.patch, total: Math.round(Number(pendingEdit.patch.netKg) * Number(pendingEdit.patch.pricePerKg)) }, supplierMap, reportKind))}</b></div><div className="col-span-2 border-t border-ink-900/10 pt-3"><p className="text-xs text-ink-500">Nama penjual</p><b>{pendingEdit.patch.name}</b></div></div>{editError && <p role="alert" className="text-sm text-red-700">{editError}</p>}<div className="flex justify-end gap-3"><button type="button" className="btn-ghost" onClick={() => { setPendingEdit(null); setEditError('') }}>Kembali</button><button type="button" className="btn-primary" onClick={confirmEdit}><Save size={16} /> Konfirmasi perubahan</button></div></div>}
      </Modal>
      <Modal open={!!loanEditTarget && !pendingLoanEdit} onClose={() => { setLoanEditTarget(null); setLoanEditForm(null); setLoanEditError('') }} title="Edit kas keluar">
        {loanEditForm && <form onSubmit={saveLoanEdit} className="space-y-4"><p className="text-sm text-ink-600">Perubahan pinjaman akan langsung tersimpan dan memperbarui saldo kas pada tanggal terkait.</p><div className="grid gap-4 sm:grid-cols-2"><Field label="Tanggal kas dipotong"><input type="date" className="input" value={loanEditForm.date} onChange={(event) => setLoanEditForm({ ...loanEditForm, date: event.target.value })} /></Field><Field label="Nama penerima"><input className="input" value={loanEditForm.name} onChange={(event) => setLoanEditForm({ ...loanEditForm, name: event.target.value })} /></Field><Field label="Nominal (Rp)"><input type="number" min="1" step="1" className="input" value={loanEditForm.amount} onChange={(event) => setLoanEditForm({ ...loanEditForm, amount: event.target.value })} /></Field><Field label="Alasan / catatan"><input className="input" value={loanEditForm.reason} onChange={(event) => setLoanEditForm({ ...loanEditForm, reason: event.target.value })} /></Field></div>{loanEditError && <p role="alert" className="text-sm text-red-700">{loanEditError}</p>}<div className="flex justify-end gap-3"><button type="button" className="btn-ghost" onClick={() => setLoanEditTarget(null)}>Batal</button><button type="submit" className="btn-primary"><Save size={16} /> Simpan</button></div></form>}
      </Modal>
      <Modal open={!!pendingLoanEdit} onClose={() => setPendingLoanEdit(null)} title="Konfirmasi perubahan kas keluar">
        {pendingLoanEdit && <div className="space-y-4"><p className="text-sm leading-relaxed text-ink-700">Periksa perubahan kas keluar <b>{pendingLoanEdit.loan.name}</b>.</p><div className="grid grid-cols-2 gap-3 rounded-xl border border-ink-900/10 bg-paper-50 p-4 text-sm"><div><p className="text-xs text-ink-500">Tanggal sebelumnya</p><b>{formatShortDate(pendingLoanEdit.loan.date)}</b></div><div><p className="text-xs text-ink-500">Tanggal baru</p><b>{formatShortDate(pendingLoanEdit.patch.date)}</b></div><div><p className="text-xs text-ink-500">Nominal sebelumnya</p><b>{formatRupiah(pendingLoanEdit.loan.amount)}</b></div><div><p className="text-xs text-ink-500">Nominal baru</p><b>{formatRupiah(parseNumber(pendingLoanEdit.patch.amount))}</b></div><div className="col-span-2 border-t border-ink-900/10 pt-3"><p className="text-xs text-ink-500">Nama penerima</p><b>{pendingLoanEdit.patch.name}</b></div></div>{loanEditError && <p role="alert" className="text-sm text-red-700">{loanEditError}</p>}<div className="flex justify-end gap-3"><button type="button" className="btn-ghost" onClick={() => { setPendingLoanEdit(null); setLoanEditError('') }}>Kembali</button><button type="button" className="btn-primary" onClick={confirmLoanEdit}><Save size={16} /> Konfirmasi perubahan</button></div></div>}
      </Modal>
      <Modal open={!!deleteTarget} onClose={() => { setDeleteTarget(null); setDeleteError('') }} title={deleteTarget?.type === 'loan' ? 'Hapus pinjaman kas' : 'Hapus catatan pembelian'}>
        {deleteTarget && <div className="space-y-4"><p className="text-sm leading-relaxed text-ink-700">Yakin menghapus {deleteTarget.type === 'loan' ? 'pinjaman kas' : 'catatan pembelian'} <b>{deleteTarget.record.name || 'ini'}</b> tanggal <b>{formatShortDate(deleteTarget.record.date)}</b> senilai <b>{formatRupiah(deleteTarget.type === 'loan' ? deleteTarget.record.amount : reportedPurchaseTotal(deleteTarget.record, supplierMap, reportKind))}</b>? {deleteTarget.type === 'loan' ? 'Saldo kas akan dihitung ulang.' : 'Catatan akan dibatalkan dan tidak ditampilkan di laporan.'}</p>{deleteError && <p role="alert" className="text-sm text-red-700">{deleteError}</p>}<div className="flex justify-end gap-3"><button type="button" className="btn-ghost" onClick={() => setDeleteTarget(null)}>Batal</button><button type="button" className="btn-danger" onClick={confirmDelete}><Trash2 size={16} /> Hapus</button></div></div>}
      </Modal>
      <Modal open={!!recap} onClose={() => setRecap(null)} title="Rekapan harian">
        {recap && <div className="space-y-4">
          <p role="status" className={`text-sm ${recap.copied ? 'text-plantation-700' : 'text-red-700'}`}>{recap.copied ? 'Sudah tersalin. Tinggal tempel ke catatan atau WhatsApp.' : 'Belum tersalin otomatis. Tekan Salin lagi, atau pilih teks di bawah lalu salin.'}</p>
          <textarea readOnly aria-label="Teks rekapan" className="input resize-none leading-relaxed tabular-nums" rows={Math.min(18, recap.text.split('\n').length + 1)} value={recap.text} />
          {recap.warnings.length > 0 ? <div className="rounded-xl border border-gold-500/35 bg-gold-400/10 px-4 py-3 text-sm text-ink-700"><p className="font-semibold text-plantation-950">Perlu diperhatikan (tidak ikut tersalin)</p><ul className="mt-1.5 list-disc space-y-1 pl-4">{recap.warnings.map((warning) => <li key={warning}>{warning}</li>)}</ul></div> : <p className="text-sm text-plantation-700">Hitungan sudah dicek dan cocok semua.</p>}
          <div className="flex justify-end gap-3"><button type="button" className="btn-ghost" onClick={() => setRecap(null)}>Tutup</button><button type="button" className="btn-primary" onClick={async () => { const copied = await copyRecap(recap.text); setRecap((current) => current && { ...current, copied }) }}><Copy size={16} /> Salin lagi</button></div>
        </div>}
      </Modal>
      <Modal open={showExportOptions} onClose={() => setShowExportOptions(false)} title="Unduh laporan">
        <div className="space-y-5">
          <p className="text-sm text-ink-600">Pilih tanggal awal dan akhir untuk menentukan isi file yang diunduh.</p>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Dari tanggal"><input type="date" className="input" value={exportRange[0]} max={exportRange[1]} onChange={(event) => setExportRange([event.target.value, exportRange[1]])} /></Field>
            <Field label="Sampai tanggal"><input type="date" className="input" value={exportRange[1]} min={exportRange[0]} onChange={(event) => setExportRange([exportRange[0], event.target.value])} /></Field>
          </div>
          <div><span className="label">Format file</span><div className="grid grid-cols-2 gap-2"><button type="button" className={exportFormat === 'pdf' ? 'btn-primary' : 'btn-ghost'} onClick={() => setExportFormat('pdf')}>PDF</button><button type="button" className={exportFormat === 'csv' ? 'btn-primary' : 'btn-ghost'} onClick={() => setExportFormat('csv')}>CSV</button></div></div>
          <p className="text-xs text-ink-500">Data pinjaman kas juga disertakan untuk laporan brondolan.</p>
          <button type="button" disabled={!exportRange[0] || !exportRange[1] || exportRange[0] > exportRange[1]} className="btn-primary w-full" onClick={downloadSelectedExport}><Download size={16} /> Unduh {exportFormat.toUpperCase()}</button>
        </div>
      </Modal>
    </div>
  )
}

function PaymentBadge({ status, onConfirm }) { return status === 'unpaid' ? <button type="button" onClick={onConfirm} className="rounded-full bg-gold-400/15 px-2 py-1 text-xs font-medium text-gold-600 transition hover:bg-gold-400/30" title="Klik untuk konfirmasi pembayaran">Belum bayar</button> : <span className="rounded-full bg-plantation-700/10 px-2 py-1 text-xs font-medium text-plantation-700">Sudah bayar</span> }
function Field({ label, children }) { return <label className="block"><span className="label">{label}</span>{children}</label> }
function ProfitLine({ label, value, highlight = false }) {
  return <div className={`rounded-xl border px-3 py-3 ${highlight ? 'border-plantation-800/15 bg-plantation-950 text-white sm:col-span-2 lg:col-span-1' : 'border-ink-900/8 bg-white text-ink-700'}`}>
    <span className={`block text-xs ${highlight ? 'text-white/65' : 'text-ink-500'}`}>{label}</span>
    <strong className="mt-1 block font-display text-lg">{value}</strong>
  </div>
}
function StoneCorrectionNote({ day, className = '' }) {
  if (day?.stoneCorrection) return <p className={`text-xs text-plantation-700 ${className}`}>Sudah dikoreksi: potongan modal batu {formatRupiah(day.stoneCorrection)} dikembalikan ke sisa kas.</p>
  if (day?.stoneCorrectionUnknown) return <p className={`text-xs text-gold-700 ${className}`}>Perlu dicek: ada modal batu {formatRupiah(day.stoneCorrectionUnknown)} di tanggal ini, tetapi catatan lama tidak cukup untuk memastikan koreksinya.</p>
  return null
}
function CloseMetric({ label, value, tone = '', hint, active = false, onClick }) {
  const toneClass = tone === 'green' ? 'text-plantation-800' : tone === 'blue' ? 'text-sky-800' : tone === 'gold' ? 'text-gold-700' : 'text-ink-900'
  return <button type="button" onClick={onClick} aria-pressed={active} className={`group min-h-28 bg-white px-5 py-4 text-left transition-colors hover:bg-plantation-50/60 focus-visible:relative focus-visible:z-10 ${active ? 'bg-plantation-50 ring-2 ring-inset ring-plantation-700/30' : ''}`}><span className="block text-xs text-ink-500">{label}</span><span className={`mt-1 block font-display text-xl ${toneClass}`}>{value}</span>{hint && <span className="mt-1.5 block text-[11px] leading-snug text-ink-500 group-hover:text-plantation-800">{hint}</span>}</button>
}
function CloseBalance({ label, value, difference = false, onClick, active = false }) {
  const known = value !== undefined && value !== null
  const numeric = Number(value || 0)
  const text = !known ? 'Belum dicatat' : `${difference && numeric > 0 ? '+' : ''}${formatRupiah(numeric)}`
  const color = !known ? 'text-ink-500' : difference && numeric < 0 ? 'text-red-700' : difference && numeric > 0 ? 'text-plantation-800' : 'text-ink-900'
  return <button type="button" onClick={onClick} aria-pressed={active} className={`w-full rounded-xl border bg-white px-4 py-3 text-left transition-colors hover:border-plantation-700/25 hover:bg-plantation-50/50 ${active ? 'border-plantation-700/30 ring-2 ring-plantation-700/15' : 'border-ink-900/8'}`}><span className="block text-xs text-ink-500">{label}</span><span className={`mt-1 block text-sm font-semibold ${color}`}>{text}</span>{difference && known && numeric !== 0 && <span className="mt-0.5 block text-[11px] text-ink-500">{numeric > 0 ? 'Uang fisik lebih' : 'Uang fisik kurang'} dari saldo sistem</span>}</button>
}

function formatSignedRupiah(value) {
  const amount = Number(value) || 0
  if (amount > 0) return `+${formatRupiah(amount)}`
  if (amount < 0) return `−${formatRupiah(Math.abs(amount))}`
  return formatRupiah(0)
}

function formatPdfSignedRupiah(value) {
  const amount = Number(value) || 0
  if (amount > 0) return `+${formatRupiah(amount)}`
  if (amount < 0) return `-${formatRupiah(Math.abs(amount))}`
  return formatRupiah(0)
}

function DifferenceValue({ label, value, signed = false, tone }) {
  const color = tone === 'red' ? 'text-red-700' : tone === 'green' ? 'text-plantation-800' : 'text-plantation-950'
  return <div><span className="block text-xs text-ink-500">{label}</span><span className={`mt-1 block font-display text-xl ${color}`}>{signed ? formatSignedRupiah(value) : formatRupiah(value)}</span></div>
}
