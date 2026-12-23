import React, { useEffect, useMemo, useState } from 'react'
import { CalendarDays, Check, ChevronLeft, ChevronRight, CircleDollarSign, Download, Droplets, Eye, FileSpreadsheet, FileText, Pencil, Plus, Scale, Trash2, X } from 'lucide-react'
import jsPDF from 'jspdf'
import autoTable from 'jspdf-autotable'
import { useData } from '../../context/DataContext'
import { formatRupiah, formatShortDate, todayKey } from '../../lib/dateUtils'
import { formatKgInput, parseKgInput } from '../../lib/kgUtils'
import { formatRupiahInput, parseRupiahInput } from '../../lib/currencyInput'
import { loadItem, saveItem } from '../../lib/storage'
import { calculateFarmHarvest } from '../../lib/farmCalculations'
import Modal from '../../components/Modal'

const blankForm = () => ({ name: '', date: todayKey(), bags: [''], pricePerKg: '', deductionPercent: '10' })
const blankPalmReport = () => ({ fruitKg: '', fruitPricePerKg: '', brondolanKg: '', brondolanPricePerKg: '', ketekKg: '', ketekPricePerKg: '', expenses: [] })
const kg = (value) => `${Number(value || 0).toLocaleString('id-ID', { maximumFractionDigits: 2 })} kg`
const bagWeight = (bags) => bags.reduce((total, value) => total + parseKgInput(value), 0)
const calculate = (weight, price, deductionPercent = 10) => {
  const payableWeight = Math.floor(weight * (1 - deductionPercent / 100) + 0.5)
  const total = payableWeight * price
  return { payableWeight, deduction: weight - payableWeight, total, half: Math.round(total / 2) }
}
const shiftDate = (date, amount) => {
  const value = new Date(`${date}T12:00:00`)
  value.setDate(value.getDate() + amount)
  return `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, '0')}-${String(value.getDate()).padStart(2, '0')}`
}
const factorySaleDate = (sale) => {
  const raw = String(sale?.date || sale?.tanggal || sale?.createdAt || '').trim()
  const isoDate = raw.match(/^(\d{4}-\d{2}-\d{2})/)
  if (isoDate) return isoDate[1]
  const localDate = raw.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/)
  return localDate ? `${localDate[3]}-${String(localDate[2]).padStart(2, '0')}-${String(localDate[1]).padStart(2, '0')}` : ''
}
const configuredManagerName = () => window.localStorage.getItem('kebunkas_rubber_manager_name')?.trim() || 'Pengurus (nama belum diisi)'

const saleExpenseAmount = (sale) => Number.isFinite(Number(sale.expenseTotal))
  ? Number(sale.expenseTotal)
  : (sale.expenses || []).reduce((sum, item) => sum + Number(item.amount || 0), 0)
const saleGrossAmount = (sale) => Number.isFinite(Number(sale.grossAmount))
  ? Number(sale.grossAmount)
  : Number(sale.weightKg || 0) * Number(sale.pricePerKg || 0)
const saleNetAmount = (sale) => Number.isFinite(Number(sale.netAmount))
  ? Number(sale.netAmount)
  : saleGrossAmount(sale) - saleExpenseAmount(sale)
const paidRubberPurchase = (record) => record.splitAmount != null && Number.isFinite(Number(record.splitAmount))
  ? Number(record.splitAmount)
  : Math.round(Number(record.totalAmount || 0) / 2)
const paidRubberPurchases = (records) => records.reduce((sum, record) => sum + paidRubberPurchase(record), 0)

function calculatePalmReport(report = blankPalmReport()) {
  const yields = [
    { key: 'fruit', name: 'Buah', quantity: parseKgInput(report.fruitKg), pricePerKg: parseRupiahInput(report.fruitPricePerKg) },
    { key: 'brondolan', name: 'Brondol', quantity: parseKgInput(report.brondolanKg), pricePerKg: parseRupiahInput(report.brondolanPricePerKg) },
    { key: 'ketek', name: 'Ketek', quantity: parseKgInput(report.ketekKg), pricePerKg: parseRupiahInput(report.ketekPricePerKg) },
  ].map((item) => ({ ...item, total: Math.round(item.quantity * item.pricePerKg) }))
  const expenses = (report.expenses || []).map((item) => ({ description: String(item.description || '').trim(), amount: parseRupiahInput(item.amount) }))
  const gross = yields.reduce((sum, item) => sum + item.total, 0)
  const totals = calculateFarmHarvest({
    fruitRows: [{ netKg: 1, pricePerKg: gross }],
    uses: expenses.map((item) => ({ purpose: item.description, amount: item.amount })),
    manager: 'no name',
  })
  return { yields, expenses, gross, expenseTotal: totals.useTotal, primaryUse: totals.primaryUse, additionalUseTotal: totals.additionalUseTotal, wageBase: totals.wageBase, managerWage: totals.managerWage, net: totals.finalTotal }
}

function splitAmong(total, names) {
  const base = Math.trunc(total / names.length)
  let remainder = total - base * names.length
  return names.map((name) => {
    const adjustment = remainder > 0 ? 1 : remainder < 0 ? -1 : 0
    remainder -= adjustment
    return [name, base + adjustment]
  })
}

function incomeDistribution(netIncome, managerWage = 0, crop = 'hasil bersih') {
  const roundedNetIncome = Math.round(Number(netIncome) || 0)
  return [
    { name: configuredManagerName(), amount: Math.round(Number(managerWage) || 0), basis: 'Upah pengurus 10%' },
    ...splitAmong(roundedNetIncome, ['Andi', 'Pendi']).map(([name, amount]) => ({ name, amount, basis: `50% dari ${crop}` })),
  ]
}

function calculateFactoryDistribution(factorySales, purchaseTotal = 0) {
  const gross = factorySales.reduce((sum, sale) => sum + saleGrossAmount(sale), 0)
  const expenses = factorySales.flatMap((sale) => sale.expenses || []).map((item) => ({ purpose: item.description, amount: Number(item.amount) || 0 }))
  const expenseTotal = expenses.reduce((sum, item) => sum + item.amount, 0)
  const primaryUse = expenses[0]?.amount || 0
  const purchases = Number(purchaseTotal) || 0
  const wageBase = Math.max(0, gross - primaryUse - purchases)
  const managerWage = Math.round(wageBase * 0.1)
  return { gross, expenses, expenseTotal, primaryUse, additionalUseTotal: Math.max(0, expenseTotal - primaryUse), purchaseTotal: purchases, wageBase, managerWage, net: gross - expenseTotal - purchases - managerWage }
}

function factoryNetAcrossDates(factorySales, rubberRecords) {
  const byDate = factorySales.reduce((groups, sale) => {
    const date = factorySaleDate(sale) || 'unknown'
    groups[date] = [...(groups[date] || []), sale]
    return groups
  }, {})
  return Object.entries(byDate).reduce((sum, [date, sales]) => {
    const purchases = paidRubberPurchases(rubberRecords.filter((record) => record.date === date))
    return sum + calculateFactoryDistribution(sales, purchases).net
  }, 0)
}

function exportCsv(records, factorySales, date) {
  const bagCount = Math.max(0, ...records.map((record) => record.bags.length))
  const purchaseHeaders = ['Tanggal', 'Nama', ...Array.from({ length: bagCount }, (_, index) => `Berat karung ${index + 1} (kg)`), 'Jumlah karung', 'Berat total (kg)', 'Potongan (%)', 'Potongan (kg)', 'Berat bersih (kg)', 'Harga per kg (Rp)', 'Total pembelian (Rp)', 'Bagian setengah (Rp)']
  const purchaseRows = records.map((record) => [record.date, record.name, ...Array.from({ length: bagCount }, (_, index) => record.bags[index] ?? ''), record.bags.length, record.totalWeightKg, record.deductionPercent ?? 10, record.deductionKg, record.payableWeightKg, record.pricePerKg, record.totalAmount, paidRubberPurchase(record)])
  const saleHeaders = ['Tanggal', 'Berat di pabrik (kg)', 'Harga jual/kg (Rp)', 'Penjualan kotor (Rp)', 'Rincian pengeluaran', 'Total pengeluaran (Rp)', 'Hasil bersih pabrik (Rp)']
  const saleRows = factorySales.map((sale) => [factorySaleDate(sale), sale.weightKg, sale.pricePerKg, saleGrossAmount(sale), (sale.expenses || []).map((item) => `${item.description}: ${formatRupiah(item.amount)}`).join(' | ') || '—', saleExpenseAmount(sale), saleNetAmount(sale)])
  const expenseHeaders = ['Tanggal', 'ID penjualan', 'Nama pengeluaran', 'Nominal (Rp)']
  const expenseRows = factorySales.flatMap((sale) => (sale.expenses || []).map((item) => [factorySaleDate(sale), sale.id, item.description, item.amount]))
  const totalPurchases = records.reduce((sum, record) => sum + Number(record.totalAmount || 0), 0)
  const totalGross = factorySales.reduce((sum, sale) => sum + saleGrossAmount(sale), 0)
  const totalExpenses = factorySales.reduce((sum, sale) => sum + saleExpenseAmount(sale), 0)
  const totalPurchasePaid = paidRubberPurchases(records)
  const factoryDistribution = calculateFactoryDistribution(factorySales, totalPurchasePaid)
  const totalNet = factoryDistribution.net
  const distribution = incomeDistribution(totalNet, factoryDistribution.managerWage, 'hasil bersih getah')
  const quote = (value) => `"${String(value ?? '').replaceAll('"', '""')}"`
  const csvRows = [
    ['KEBUN PAL 6 · LAPORAN GETAH', formatShortDate(date)], ['Luas lahan', '47,92 hektar'],
    [], ['RINGKASAN'],
    ['Pembelian getah', totalPurchases],
    ['Penjualan pabrik kotor', totalGross],
    ['Total pengeluaran pabrik', totalExpenses],
    ['Pembelian getah dibayar (bagian 1/2)', totalPurchasePaid],
    ['Dasar upah getah', factoryDistribution.wageBase],
    [`Upah pengurus getah · ${configuredManagerName()} (10%)`, factoryDistribution.managerWage],
    ['Total bersih pembagian getah', totalNet],
    [], ['PEMBELIAN GETAH'], purchaseHeaders, ...purchaseRows,
    ['TOTAL PEMBELIAN', '', ...Array(bagCount).fill(''), '', records.reduce((sum, record) => sum + Number(record.totalWeightKg || 0), 0), '', records.reduce((sum, record) => sum + Number(record.deductionKg || 0), 0), records.reduce((sum, record) => sum + Number(record.payableWeightKg || 0), 0), '', totalPurchases, totalPurchasePaid],
    [], ['PENJUALAN GETAH DI PABRIK'], saleHeaders, ...saleRows,
    ['TOTAL PENJUALAN PABRIK', '', '', totalGross, '', totalExpenses, ''],
    [], ['RINCIAN PENGELUARAN PABRIK'], expenseHeaders, ...expenseRows,
    ['TOTAL PENGELUARAN', '', '', totalExpenses],
    [], ['PEMBAGIAN HASIL BERSIH GETAH'], ['Penerima', 'Bagian', 'Nominal (Rp)'],
    ...distribution.map((item) => [item.name, item.basis, item.amount]),
  ]
  const contents = '\uFEFF' + csvRows.map((row) => row.map(quote).join(';')).join('\r\n')
  const link = document.createElement('a')
  const url = URL.createObjectURL(new Blob([contents], { type: 'text/csv;charset=utf-8;' }))
  link.href = url
  link.download = `laporan-getah-kebun-pal-6-${date}.csv`
  link.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

function exportPalmCsv(date, palmReport) {
  const palm = calculatePalmReport(palmReport)
  const quote = (value) => `"${String(value ?? '').replaceAll('"', '""')}"`
  const csvRows = [
    ['KEBUN PAL 6 · LAPORAN SAWIT', formatShortDate(date)], ['Luas lahan', '47,92 hektar'],
    [], ['HASIL SAWIT'], ['Jenis hasil', 'Berat (kg)', 'Harga/kg (Rp)', 'Jumlah (Rp)'],
    ...palm.yields.map((item) => [item.name, item.quantity, item.pricePerKg, item.total]),
    ['TOTAL HASIL SAWIT', '', '', palm.gross],
    [], ['PENGELUARAN SAWIT'], ['Keperluan', 'Nominal (Rp)'],
    ...palm.expenses.map((item) => [item.description || '—', item.amount]),
    ['TOTAL PENGELUARAN SAWIT', palm.expenseTotal],
    ['Pemakaian utama', palm.primaryUse], ['Dasar upah', palm.wageBase],
    [`Upah pengurus · ${configuredManagerName()} (10%)`, palm.managerWage],
    ['Pemakaian tambahan', palm.additionalUseTotal], ['Hasil akhir sawit', palm.net],
    [], ['PEMBAGIAN HASIL BERSIH SAWIT'], ['Penerima', 'Pembagian', 'Nominal (Rp)'],
    ...incomeDistribution(palm.net, palm.managerWage, 'hasil bersih sawit').map((item) => [item.name, item.basis, item.amount]),
  ]
  const contents = '\uFEFF' + csvRows.map((row) => row.map(quote).join(';')).join('\r\n')
  const link = document.createElement('a')
  const url = URL.createObjectURL(new Blob([contents], { type: 'text/csv;charset=utf-8;' }))
  link.href = url
  link.download = `laporan-sawit-kebun-pal-6-${date}.csv`
  link.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

function exportPdf(records, factorySales, date) {
  const pdf = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' })
  const totalWeight = records.reduce((sum, record) => sum + Number(record.totalWeightKg || 0), 0)
  const totalNetWeight = records.reduce((sum, record) => sum + Number(record.payableWeightKg || 0), 0)
  const totalHalf = paidRubberPurchases(records)
  const totalPurchases = records.reduce((sum, record) => sum + Number(record.totalAmount || 0), 0)
  const totalGross = factorySales.reduce((sum, sale) => sum + saleGrossAmount(sale), 0)
  const totalExpenses = factorySales.reduce((sum, sale) => sum + saleExpenseAmount(sale), 0)
  const factoryDistribution = calculateFactoryDistribution(factorySales, totalHalf)
  const totalFactoryNet = factoryDistribution.net
  const distribution = incomeDistribution(totalFactoryNet, factoryDistribution.managerWage, 'hasil bersih getah')
  const width = pdf.internal.pageSize.getWidth()
  pdf.setFillColor(22, 48, 42)
  pdf.roundedRect(12, 11, width - 24, 38, 4, 4, 'F')
  pdf.setFillColor(227, 177, 85)
  pdf.roundedRect(12, 11, 3, 38, 1.5, 1.5, 'F')
  pdf.setTextColor(255, 255, 255)
  pdf.setFont('helvetica', 'bold')
  pdf.setFontSize(17)
  pdf.text('KEBUN PAL 6', 21, 23)
  pdf.setFont('helvetica', 'normal')
  pdf.setFontSize(9)
  pdf.setTextColor(220, 233, 225)
  pdf.text(`LAPORAN GETAH  ·  ${formatShortDate(date)}  ·  47,92 hektar`, 21, 33)
  autoTable(pdf, {
    startY: 54,
    body: [
      ['Pembelian getah kotor', formatRupiah(totalPurchases), 'Pembelian getah dibayar (bagian 1/2)', formatRupiah(totalHalf)],
      ['Penjualan pabrik', formatRupiah(totalGross), 'Pengeluaran pabrik', `- ${formatRupiah(totalExpenses)}`],
      [`Upah pengurus · ${configuredManagerName()} (10%)`, formatRupiah(factoryDistribution.managerWage), 'Dasar upah', formatRupiah(factoryDistribution.wageBase)],
      ['Berat kotor - bersih', `${kg(totalWeight)} - ${kg(totalNetWeight)}`, 'Luas lahan', '47,92 hektar'],
      ['Total bersih pembagian getah', formatRupiah(totalFactoryNet), '', ''],
    ],
    theme: 'grid',
    styles: { fontSize: 8.5, cellPadding: 2.6, textColor: [31, 42, 36], lineColor: [218, 225, 220], lineWidth: 0.2, fillColor: [251, 248, 242] },
    columnStyles: { 0: { cellWidth: 44, fontStyle: 'normal', textColor: [100, 112, 104] }, 1: { cellWidth: 88, fontStyle: 'bold' }, 2: { cellWidth: 44, fontStyle: 'normal', textColor: [100, 112, 104] }, 3: { cellWidth: 85, fontStyle: 'bold' } },
    margin: { left: 12, right: 12 },
  })
  let sectionY = pdf.lastAutoTable.finalY + 9
  pdf.setFont('helvetica', 'bold')
  pdf.setFontSize(11)
  pdf.setTextColor(22, 48, 42)
  pdf.text('PEMBELIAN GETAH', 14, sectionY)
  autoTable(pdf, {
    startY: sectionY + 4,
    head: [['Tanggal', 'Nama', 'Rincian berat karung', 'Berat total', 'Potongan (%) / kg', 'Berat bersih', 'Harga/kg', 'Total hasil', 'Bagian 1/2']],
    body: records.length ? records.map((record) => [
      formatShortDate(record.date),
      record.name,
      record.bags.map((weight, index) => `${index + 1}: ${kg(weight)}`).join(' · '),
      kg(record.totalWeightKg),
      `${record.deductionPercent ?? 10}% · ${kg(record.deductionKg)}`,
      kg(record.payableWeightKg),
      formatRupiah(record.pricePerKg),
      formatRupiah(record.totalAmount),
      formatRupiah(paidRubberPurchase(record)),
    ]) : [['—', 'Tidak ada pembelian getah pada tanggal ini', '—', '—', '—', '—', '—', '—', '—']],
    foot: [['TOTAL', `${records.length} catatan`, '', kg(totalWeight), '', kg(totalNetWeight), '', '', formatRupiah(totalHalf)]],
    theme: 'grid',
    styles: { fontSize: 7.5, cellPadding: 2.2, overflow: 'linebreak', textColor: [31, 42, 36], lineColor: [211, 219, 214], lineWidth: 0.2 },
    headStyles: { fillColor: [42, 82, 69], textColor: 255, fontStyle: 'bold', lineColor: [211, 219, 214], lineWidth: 0.2 },
    footStyles: { fillColor: [247, 244, 236], textColor: [45, 62, 53], fontStyle: 'bold', lineColor: [205, 214, 208], lineWidth: 0.25 },
    alternateRowStyles: { fillColor: [251, 248, 242] },
    columnStyles: { 2: { cellWidth: 47 }, 1: { cellWidth: 28 } },
    margin: { left: 12, right: 12 },
  })
  let nextY = pdf.lastAutoTable.finalY + 10
  if (nextY > pdf.internal.pageSize.getHeight() - 35) { pdf.addPage(); nextY = 18 }
  pdf.setFont('helvetica', 'bold')
  pdf.setFontSize(11)
  pdf.setTextColor(22, 48, 42)
  pdf.text('PENJUALAN GETAH DI PABRIK', 14, nextY)
  autoTable(pdf, {
    startY: nextY + 4,
    head: [['Tanggal', 'Berat', 'Harga/kg', 'Penjualan kotor', 'Rincian pengeluaran', 'Total pengeluaran', 'Hasil bersih']],
    body: factorySales.length ? factorySales.map((sale) => [
      formatShortDate(factorySaleDate(sale)), kg(sale.weightKg), formatRupiah(sale.pricePerKg), formatRupiah(saleGrossAmount(sale)),
      (sale.expenses || []).map((item) => `${item.description}: ${formatRupiah(item.amount)}`).join(' · ') || '—',
      formatRupiah(saleExpenseAmount(sale)), formatRupiah(saleNetAmount(sale)),
    ]) : [['—', '—', '—', '—', 'Tidak ada penjualan pabrik pada tanggal ini', '—', '—']],
    foot: [['TOTAL', `${factorySales.length} catatan`, '', formatRupiah(totalGross), '', formatRupiah(totalExpenses), '']],
    theme: 'grid',
    styles: { fontSize: 7.5, cellPadding: 2.2, overflow: 'linebreak', textColor: [31, 42, 36], lineColor: [211, 219, 214], lineWidth: 0.2 },
    headStyles: { fillColor: [42, 82, 69], textColor: 255, fontStyle: 'bold', lineColor: [211, 219, 214], lineWidth: 0.2 },
    footStyles: { fillColor: [247, 244, 236], textColor: [45, 62, 53], fontStyle: 'bold', lineColor: [205, 214, 208], lineWidth: 0.25 },
    alternateRowStyles: { fillColor: [251, 248, 242] },
    columnStyles: { 4: { cellWidth: 58 } },
    margin: { left: 12, right: 12 },
  })
  nextY = pdf.lastAutoTable.finalY + 12
  const expenseRows = factorySales.flatMap((sale) => (sale.expenses || []).map((item) => [formatShortDate(factorySaleDate(sale)), item.description, formatRupiah(item.amount)]))
  if (expenseRows.length) {
    if (nextY > pdf.internal.pageSize.getHeight() - 35) { pdf.addPage(); nextY = 18 }
    pdf.setFont('helvetica', 'bold')
    pdf.setFontSize(11)
    pdf.setTextColor(22, 48, 42)
    pdf.text('RINCIAN PENGELUARAN PABRIK', 14, nextY)
    autoTable(pdf, {
      startY: nextY + 4,
      head: [['Tanggal', 'Keperluan', 'Nominal']],
      body: expenseRows,
      foot: [['TOTAL PENGELUARAN', '', formatRupiah(totalExpenses)]],
      theme: 'grid',
      styles: { fontSize: 8, cellPadding: 2.2, textColor: [31, 42, 36], lineColor: [211, 219, 214], lineWidth: 0.2 },
      headStyles: { fillColor: [42, 82, 69], textColor: 255, fontStyle: 'bold', lineColor: [211, 219, 214], lineWidth: 0.2 },
      footStyles: { fillColor: [247, 244, 236], textColor: [45, 62, 53], fontStyle: 'bold', lineColor: [205, 214, 208], lineWidth: 0.25 },
      margin: { left: 12, right: 12 },
    })
  }
  nextY = pdf.lastAutoTable.finalY + 12
  if (nextY > pdf.internal.pageSize.getHeight() - 70) { pdf.addPage(); nextY = 18 }
  pdf.setFont('helvetica', 'bold')
  pdf.setFontSize(10)
  pdf.setTextColor(22, 48, 42)
  pdf.text('PERHITUNGAN UPAH PENGURUS GETAH', 14, nextY)
  autoTable(pdf, {
    startY: nextY + 4,
    head: [['Rincian perhitungan', 'Nominal']],
    body: [
      ['Penjualan kotor pabrik', formatRupiah(factoryDistribution.gross)],
      ['Pemakaian utama', `- ${formatRupiah(factoryDistribution.primaryUse)}`],
      ['Pembelian getah hari ini (bagian 1/2 yang dibayar)', `- ${formatRupiah(factoryDistribution.purchaseTotal)}`],
      ['Dasar upah (hasil - pemakaian utama - pembayaran getah)', formatRupiah(factoryDistribution.wageBase)],
      [`Upah pengurus · ${configuredManagerName()} (10%)`, `- ${formatRupiah(factoryDistribution.managerWage)}`],
      ['Pemakaian tambahan', factoryDistribution.additionalUseTotal > 0 ? `- ${formatRupiah(factoryDistribution.additionalUseTotal)}` : formatRupiah(0)],
      ['Hasil akhir getah', formatRupiah(totalFactoryNet)],
    ],
    theme: 'grid',
    styles: { font: 'helvetica', fontSize: 8.5, cellPadding: 2.4, textColor: [31, 42, 36], lineColor: [211, 219, 214], lineWidth: 0.2 },
    headStyles: { fillColor: [42, 82, 69], textColor: 255, fontStyle: 'bold', lineWidth: 0.2 },
    columnStyles: { 0: { cellWidth: 120 }, 1: { cellWidth: 153, halign: 'right', fontStyle: 'bold' } },
    margin: { left: 12, right: 12 },
  })
  nextY = pdf.lastAutoTable.finalY + 12
  if (nextY > pdf.internal.pageSize.getHeight() - 48) { pdf.addPage(); nextY = 18 }
  pdf.setFont('helvetica', 'bold')
  pdf.setFontSize(11)
  pdf.setTextColor(22, 48, 42)
  pdf.text('PEMBAGIAN HASIL BERSIH GETAH', 14, nextY)
  pdf.setFillColor(235, 241, 237)
  pdf.roundedRect(12, nextY + 5, width - 24, 14, 2, 2, 'F')
  pdf.setTextColor(45, 62, 53)
  pdf.setFont('helvetica', 'bold')
  pdf.setFontSize(10)
  pdf.text('TOTAL BERSIH PEMBAGIAN GETAH', 17, nextY + 14)
  pdf.text(formatRupiah(totalFactoryNet), width - 17, nextY + 14, { align: 'right' })
  autoTable(pdf, {
    startY: nextY + 24,
    head: [['Penerima', 'Pembagian', 'Nominal']],
    body: distribution.map((item) => [item.name, item.basis, formatRupiah(item.amount)]),
    theme: 'grid',
    styles: { font: 'helvetica', fontSize: 8.5, cellPadding: 2.8, textColor: [31, 42, 36], lineColor: [211, 219, 214], lineWidth: 0.2, valign: 'middle' },
    headStyles: { fillColor: [22, 48, 42], textColor: 255, fontStyle: 'bold', lineColor: [211, 219, 214], lineWidth: 0.2 },
    footStyles: { fillColor: [247, 244, 236], textColor: [45, 62, 53], fontStyle: 'bold', lineColor: [205, 214, 208], lineWidth: 0.25 },
    alternateRowStyles: { fillColor: [249, 247, 241] },
    columnStyles: { 0: { cellWidth: 60 }, 1: { cellWidth: 143 }, 2: { cellWidth: 70, halign: 'right', fontStyle: 'bold' } },
    margin: { left: 12, right: 12 },
  })
  const pages = pdf.getNumberOfPages()
  for (let page = 1; page <= pages; page += 1) {
    pdf.setPage(page)
    pdf.setFont('helvetica', 'normal')
    pdf.setFontSize(8)
    pdf.setTextColor(115, 128, 119)
    pdf.text('Kebun Pal 6 · Laporan Getah', 12, pdf.internal.pageSize.getHeight() - 7)
    pdf.text(`${page} / ${pages}`, width - 12, pdf.internal.pageSize.getHeight() - 7, { align: 'right' })
  }
  pdf.save(`laporan-getah-kebun-pal-6-${date}.pdf`)
}

function exportPalmPdf(date, palmReport) {
  const pdf = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' })
  const palm = calculatePalmReport(palmReport)
  const distribution = incomeDistribution(palm.net, palm.managerWage, 'hasil bersih sawit')
  const width = pdf.internal.pageSize.getWidth()
  pdf.setFillColor(22, 48, 42)
  pdf.roundedRect(12, 11, width - 24, 38, 4, 4, 'F')
  pdf.setFillColor(227, 177, 85)
  pdf.roundedRect(12, 11, 3, 38, 1.5, 1.5, 'F')
  pdf.setTextColor(255, 255, 255)
  pdf.setFont('helvetica', 'bold')
  pdf.setFontSize(17)
  pdf.text('KEBUN PAL 6', 21, 23)
  pdf.setFont('helvetica', 'normal')
  pdf.setFontSize(9)
  pdf.setTextColor(220, 233, 225)
  pdf.text(`LAPORAN SAWIT  ·  ${formatShortDate(date)}  ·  47,92 hektar`, 21, 33)
  autoTable(pdf, {
    startY: 56,
    head: [['Jenis hasil', 'Berat (kg)', 'Harga/kg', 'Jumlah hasil']],
    body: palm.yields.map((item) => [item.name, kg(item.quantity), formatRupiah(item.pricePerKg), formatRupiah(item.total)]),
    foot: [['TOTAL HASIL SAWIT', '', '', formatRupiah(palm.gross)]],
    theme: 'grid',
    styles: { font: 'helvetica', fontSize: 9, cellPadding: 3, textColor: [31, 42, 36], lineColor: [211, 219, 214], lineWidth: 0.2 },
    headStyles: { fillColor: [22, 48, 42], textColor: 255, fontStyle: 'bold', lineWidth: 0.2 },
    footStyles: { fillColor: [247, 244, 236], textColor: [45, 62, 53], fontStyle: 'bold', lineWidth: 0.25 },
    columnStyles: { 1: { halign: 'right' }, 2: { halign: 'right' }, 3: { halign: 'right', fontStyle: 'bold' } },
    margin: { left: 12, right: 12 },
  })
  let nextY = pdf.lastAutoTable.finalY + 10
  pdf.setFont('helvetica', 'bold')
  pdf.setFontSize(11)
  pdf.setTextColor(22, 48, 42)
  pdf.text('PENGELUARAN SAWIT', 14, nextY)
  autoTable(pdf, {
    startY: nextY + 4,
    head: [['Keperluan', 'Nominal']],
    body: palm.expenses.length ? palm.expenses.map((item) => [item.description || '—', formatRupiah(item.amount)]) : [['Tidak ada pengeluaran', formatRupiah(0)]],
    foot: [['TOTAL PENGELUARAN SAWIT', formatRupiah(palm.expenseTotal)]],
    theme: 'grid',
    styles: { font: 'helvetica', fontSize: 9, cellPadding: 3, textColor: [31, 42, 36], lineColor: [211, 219, 214], lineWidth: 0.2 },
    headStyles: { fillColor: [42, 82, 69], textColor: 255, fontStyle: 'bold', lineWidth: 0.2 },
    footStyles: { fillColor: [247, 244, 236], textColor: [45, 62, 53], fontStyle: 'bold', lineWidth: 0.25 },
    columnStyles: { 1: { halign: 'right', fontStyle: 'bold' } },
    margin: { left: 12, right: 12 },
  })
  pdf.addPage()
  nextY = 18
  pdf.setFont('helvetica', 'bold')
  pdf.setFontSize(10)
  pdf.setTextColor(22, 48, 42)
  pdf.text('PERHITUNGAN UPAH PENGURUS SAWIT', 14, nextY)
  autoTable(pdf, {
    startY: nextY + 4,
    head: [['Rincian perhitungan', 'Nominal']],
    body: [
      ['Total hasil sawit', formatRupiah(palm.gross)],
      ['Pemakaian utama', `- ${formatRupiah(palm.primaryUse)}`],
      ['Dasar upah (hasil - pemakaian utama)', formatRupiah(palm.wageBase)],
      [`Upah pengurus · ${configuredManagerName()} (10%)`, `- ${formatRupiah(palm.managerWage)}`],
      ['Pemakaian tambahan', palm.additionalUseTotal > 0 ? `- ${formatRupiah(palm.additionalUseTotal)}` : formatRupiah(0)],
      ['Hasil akhir sawit', formatRupiah(palm.net)],
    ],
    theme: 'grid',
    styles: { font: 'helvetica', fontSize: 8.5, cellPadding: 2.4, textColor: [31, 42, 36], lineColor: [211, 219, 214], lineWidth: 0.2 },
    headStyles: { fillColor: [42, 82, 69], textColor: 255, fontStyle: 'bold', lineWidth: 0.2 },
    columnStyles: { 0: { cellWidth: 120 }, 1: { cellWidth: 153, halign: 'right', fontStyle: 'bold' } },
    margin: { left: 12, right: 12 },
  })
  nextY = pdf.lastAutoTable.finalY + 10
  pdf.setFont('helvetica', 'bold')
  pdf.setFontSize(11)
  pdf.setTextColor(22, 48, 42)
  pdf.text('PEMBAGIAN HASIL BERSIH SAWIT', 14, nextY)
  pdf.setFillColor(235, 241, 237)
  pdf.roundedRect(12, nextY + 5, width - 24, 14, 2, 2, 'F')
  pdf.setTextColor(45, 62, 53)
  pdf.setFont('helvetica', 'bold')
  pdf.setFontSize(10)
  pdf.text('TOTAL BERSIH PEMBAGIAN SAWIT', 17, nextY + 14)
  pdf.text(formatRupiah(palm.net), width - 17, nextY + 14, { align: 'right' })
  autoTable(pdf, {
    startY: nextY + 24,
    head: [['Penerima', 'Pembagian', 'Nominal']],
    body: distribution.map((item) => [item.name, item.basis, formatRupiah(item.amount)]),
    theme: 'grid',
    styles: { font: 'helvetica', fontSize: 9, cellPadding: 3, textColor: [31, 42, 36], lineColor: [211, 219, 214], lineWidth: 0.2 },
    headStyles: { fillColor: [22, 48, 42], textColor: 255, fontStyle: 'bold', lineWidth: 0.2 },
    footStyles: { fillColor: [247, 244, 236], textColor: [45, 62, 53], fontStyle: 'bold', lineWidth: 0.25 },
    columnStyles: { 0: { cellWidth: 60 }, 1: { cellWidth: 143 }, 2: { cellWidth: 70, halign: 'right', fontStyle: 'bold' } },
    margin: { left: 12, right: 12 },
  })
  const pages = pdf.getNumberOfPages()
  for (let page = 1; page <= pages; page += 1) {
    pdf.setPage(page)
    pdf.setFont('helvetica', 'normal')
    pdf.setFontSize(8)
    pdf.setTextColor(115, 128, 119)
    pdf.text('Kebun Pal 6 · Laporan Sawit', 12, pdf.internal.pageSize.getHeight() - 7)
    pdf.text(`${page} / ${pages}`, width - 12, pdf.internal.pageSize.getHeight() - 7, { align: 'right' })
  }
  pdf.save(`laporan-sawit-kebun-pal-6-${date}.pdf`)
}

export default function Rubber() {
  const { rubberRecords, addRubberRecord, updateRubberRecord, deleteRubberRecord, rubberFactorySales, addRubberFactorySale, updateRubberFactorySale, deleteRubberFactorySale } = useData()
  const [formOpen, setFormOpen] = useState(false)
  const [editingId, setEditingId] = useState(null)
  const [form, setForm] = useState(blankForm)
  const [formError, setFormError] = useState('')
  const [viewRecord, setViewRecord] = useState(null)
  const [notice, setNotice] = useState('')
  const [factoryForm, setFactoryForm] = useState({ date: todayKey(), weightKg: '', pricePerKg: '', expenses: [] })
  const [editingFactorySaleId, setEditingFactorySaleId] = useState(null)
  const [factoryError, setFactoryError] = useState('')
  const today = todayKey()
  const monthStart = `${today.slice(0, 7)}-01`
  const [rubberRangeStart, setRubberRangeStart] = useState(monthStart)
  const [rubberRangeEnd, setRubberRangeEnd] = useState(today)
  const [palmRangeStart, setPalmRangeStart] = useState(monthStart)
  const [palmRangeEnd, setPalmRangeEnd] = useState(today)
  const latestRecordDate = [...rubberRecords].map((record) => record.date).filter(Boolean).sort().at(-1) || today
  const latestFactoryDate = [...rubberFactorySales].map(factorySaleDate).filter(Boolean).sort().at(-1) || today
  const [selectedDate, setSelectedDate] = useState(latestRecordDate)
  const [selectedFactoryDate, setSelectedFactoryDate] = useState(latestFactoryDate)
  const [reportDate, setReportDate] = useState(latestFactoryDate)
  const [managerName, setManagerName] = useState(configuredManagerName)
  const [palmReports, setPalmReports] = useState(() => loadItem('palmReports', {}))
  const [palmDrafts, setPalmDrafts] = useState(() => loadItem('palmReportDrafts', {}))
  const [palmFormOpen, setPalmFormOpen] = useState(true)
  const [palmViewDate, setPalmViewDate] = useState(null)
  const [activeSection, setActiveSection] = useState('rubber')
  const [activeRubberSection, setActiveRubberSection] = useState('records')

  const records = useMemo(() => [...rubberRecords].sort((a, b) => b.date.localeCompare(a.date) || String(b.createdAt).localeCompare(String(a.createdAt))), [rubberRecords])
  useEffect(() => { if (records.length && (selectedDate === today || !records.some((record) => record.date === selectedDate))) setSelectedDate(latestRecordDate) }, [records.length, latestRecordDate, selectedDate, today])
  useEffect(() => { if (rubberFactorySales.length && (selectedFactoryDate === today || !rubberFactorySales.some((sale) => factorySaleDate(sale) === selectedFactoryDate))) { setSelectedFactoryDate(latestFactoryDate); setReportDate(latestFactoryDate) } }, [rubberFactorySales.length, latestFactoryDate, selectedFactoryDate, today])
  const totalWeight = records.reduce((sum, item) => sum + Number(item.totalWeightKg || 0), 0)
  const totalNetWeight = records.reduce((sum, item) => sum + Number(item.payableWeightKg || 0), 0)
  const totalFactoryNetIncome = factoryNetAcrossDates(rubberFactorySales, rubberRecords)
  const todayRecords = records.filter((item) => item.date === todayKey())
  const dailyRecords = records.filter((item) => item.date === selectedDate)
  const recordDates = [...new Set(records.map((record) => record.date).filter(Boolean))].sort((a, b) => b.localeCompare(a))
  const rubberRangeValid = rubberRangeStart && rubberRangeEnd && rubberRangeStart <= rubberRangeEnd
  const rubberRangeDates = rubberRangeValid ? [...new Set(rubberFactorySales.map(factorySaleDate)
    .filter((date) => date && date >= rubberRangeStart && date <= rubberRangeEnd))].sort((a, b) => a.localeCompare(b)) : []
  const rubberRangeRows = rubberRangeDates.map((date) => {
    const purchases = records.filter((record) => record.date === date)
    const sales = rubberFactorySales.filter((sale) => factorySaleDate(sale) === date)
    const purchasePaid = paidRubberPurchases(purchases)
    const distribution = calculateFactoryDistribution(sales, purchasePaid)
    const notes = [
      ...sales.flatMap((sale) => (sale.expenses || []).map((expense) => expense.description).filter(Boolean)),
      ...purchases.map((record) => `Pembelian getah: ${record.name}`),
    ]
    return { date, sales, distribution, note: notes.join(', ') }
  })
  const rubberRangeNetAmount = rubberRangeRows.reduce((sum, row) => sum + row.distribution.net, 0)
  const factorySaleDates = [...new Set(rubberFactorySales.map(factorySaleDate).filter(Boolean))].sort((a, b) => b.localeCompare(a))
  const dailyFactorySales = rubberFactorySales.filter((sale) => factorySaleDate(sale) === selectedFactoryDate).sort((a, b) => String(a.createdAt || '').localeCompare(String(b.createdAt || '')))
  const dailyWeight = dailyRecords.reduce((sum, item) => sum + Number(item.totalWeightKg || 0), 0)
  const dailyNetWeight = dailyRecords.reduce((sum, item) => sum + Number(item.payableWeightKg || 0), 0)
  const dailyTotal = dailyRecords.reduce((sum, item) => sum + Number(item.totalAmount || 0), 0)
  const dailyHalf = dailyRecords.reduce((sum, item) => sum + Number(item.splitAmount || 0), 0)
  const factoryDayGross = dailyFactorySales.reduce((sum, sale) => sum + saleGrossAmount(sale), 0)
  const factoryDayExpenses = dailyFactorySales.reduce((sum, sale) => sum + Number(sale.expenseTotal || 0), 0)
  const factoryDayPurchases = paidRubberPurchases(rubberRecords.filter((record) => record.date === selectedFactoryDate))
  const factoryDayNet = calculateFactoryDistribution(dailyFactorySales, factoryDayPurchases).net
  const previewWeight = bagWeight(form.bags)
  const previewDeductionPercent = Number(String(form.deductionPercent ?? 10).replace(',', '.'))
  const preview = calculate(previewWeight, parseRupiahInput(form.pricePerKg), Number.isFinite(previewDeductionPercent) ? previewDeductionPercent : 10)
  const exportRecords = records.filter((record) => record.date === reportDate)
  const exportFactorySales = rubberFactorySales.filter((sale) => factorySaleDate(sale) === reportDate)
  const exportPurchaseTotal = exportRecords.reduce((sum, item) => sum + Number(item.totalAmount || 0), 0)
  const exportPurchasePaid = paidRubberPurchases(exportRecords)
  const exportFactoryDistribution = calculateFactoryDistribution(exportFactorySales, exportPurchasePaid)
  const exportFactoryNet = exportFactoryDistribution.net
  const palmReport = palmDrafts[reportDate] || palmReports[reportDate] || blankPalmReport()
  const palmExpenseInputs = palmReport.expenses || []
  const palm = calculatePalmReport(palmReport)
  const savedPalmDates = Object.keys(palmReports).filter((date) => date && palmReports[date]).sort((a, b) => b.localeCompare(a))
  const palmRangeValid = palmRangeStart && palmRangeEnd && palmRangeStart <= palmRangeEnd
  const palmRangeRows = palmRangeValid ? savedPalmDates.filter((date) => date >= palmRangeStart && date <= palmRangeEnd).sort((a, b) => a.localeCompare(b)).map((date) => {
    const report = calculatePalmReport(palmReports[date])
    const netKg = report.yields.reduce((sum, item) => sum + Number(item.quantity || 0), 0)
    const note = report.expenses.map((item) => item.description).filter(Boolean).join(', ')
    return { date, report, netKg, note }
  }) : []
  const palmRangeNetKg = palmRangeRows.reduce((sum, row) => sum + row.netKg, 0)
  const palmRangeNetAmount = palmRangeRows.reduce((sum, row) => sum + row.report.net, 0)
  const palmViewed = palmViewDate ? calculatePalmReport(palmReports[palmViewDate]) : null
  const palmHasData = [palmReport.fruitKg, palmReport.fruitPricePerKg, palmReport.brondolanKg, palmReport.brondolanPricePerKg, palmReport.ketekKg, palmReport.ketekPricePerKg].some((value) => String(value || '').trim()) || palmExpenseInputs.some((item) => item.description || item.amount)
  const distribution = incomeDistribution(exportFactoryNet, exportFactoryDistribution.managerWage, 'hasil bersih getah')
  const exportAvailable = exportRecords.length > 0 || exportFactorySales.length > 0
  const factoryGross = parseKgInput(factoryForm.weightKg) * parseRupiahInput(factoryForm.pricePerKg)
  const factoryExpenseTotal = factoryForm.expenses.reduce((sum, item) => sum + parseRupiahInput(item.amount), 0)

  function updatePalmReport(nextReport) {
    setPalmDrafts((previous) => {
      const updated = { ...previous, [reportDate]: { ...(previous[reportDate] || palmReports[reportDate] || blankPalmReport()), ...nextReport } }
      saveItem('palmReportDrafts', updated)
      return updated
    })
  }

  function savePalmReport() {
    const report = { ...palmReport, savedAt: new Date().toISOString() }
    const updatedReports = { ...palmReports, [reportDate]: report }
    const updatedDrafts = { ...palmDrafts }
    delete updatedDrafts[reportDate]
    setPalmReports(updatedReports)
    saveItem('palmReports', updatedReports)
    setPalmDrafts(updatedDrafts)
    saveItem('palmReportDrafts', updatedDrafts)
    setPalmFormOpen(false)
    setNotice(`Laporan sawit ${formatShortDate(reportDate)} berhasil disimpan.`)
  }

  function deletePalmReport(date) {
    if (!window.confirm(`Hapus laporan sawit tanggal ${formatShortDate(date)}?`)) return
    const updatedReports = { ...palmReports }
    delete updatedReports[date]
    const updatedDrafts = { ...palmDrafts }
    delete updatedDrafts[date]
    setPalmReports(updatedReports)
    saveItem('palmReports', updatedReports)
    setPalmDrafts(updatedDrafts)
    saveItem('palmReportDrafts', updatedDrafts)
    setNotice(`Laporan sawit ${formatShortDate(date)} berhasil dihapus.`)
  }

  function saveFactorySale(event) {
    event.preventDefault()
    const result = editingFactorySaleId
      ? updateRubberFactorySale(editingFactorySaleId, factoryForm)
      : addRubberFactorySale(factoryForm)
    if (!result.ok) return setFactoryError(result.message)
    setSelectedFactoryDate(factoryForm.date)
    setFactoryError('')
    setEditingFactorySaleId(null)
    setFactoryForm({ date: todayKey(), weightKg: '', pricePerKg: '', expenses: [] })
    setNotice(editingFactorySaleId ? 'Riwayat penjualan dan pemakaian berhasil diperbarui.' : 'Penjualan pabrik berhasil disimpan.')
  }

  function editFactorySale(sale) {
    setActiveSection('rubber')
    setActiveRubberSection('factory')
    setEditingFactorySaleId(sale.id)
    setFactoryForm({
      date: factorySaleDate(sale),
      weightKg: formatKgInput(String(sale.weightKg ?? '').replace('.', ',')),
      pricePerKg: formatRupiahInput(sale.pricePerKg),
      expenses: (sale.expenses || []).map((item) => ({ description: item.description || '', amount: formatRupiahInput(item.amount) })),
    })
    setFactoryError('')
    setNotice('')
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  function cancelFactorySaleEdit() {
    setEditingFactorySaleId(null)
    setFactoryForm({ date: todayKey(), weightKg: '', pricePerKg: '', expenses: [] })
    setFactoryError('')
  }

  function openCreate() {
    setActiveSection('rubber')
    setActiveRubberSection('records')
    setEditingId(null)
    setForm(blankForm())
    setFormError('')
    setNotice('')
    setFormOpen(true)
  }

  function openEdit(record) {
    setActiveSection('rubber')
    setActiveRubberSection('records')
    setEditingId(record.id)
    setForm({ name: record.name, date: record.date, bags: record.bags.map((value) => formatKgInput(String(value).replace('.', ','))), pricePerKg: formatRupiahInput(record.pricePerKg), deductionPercent: String(record.deductionPercent ?? 10) })
    setFormError('')
    setNotice('')
    setFormOpen(true)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  function save(event) {
    event.preventDefault()
    setFormError('')
    const result = editingId ? updateRubberRecord(editingId, form) : addRubberRecord(form)
    if (!result.ok) return setFormError(result.message)
    setFormOpen(false)
    setForm(blankForm())
    setEditingId(null)
    setNotice(editingId ? 'Catatan getah berhasil diperbarui.' : 'Catatan getah berhasil disimpan.')
  }

  function remove(record) {
    if (!window.confirm(`Hapus catatan getah ${record.name} tanggal ${formatShortDate(record.date)}?`)) return
    const result = deleteRubberRecord(record.id)
    if (!result.ok) return setNotice(result.message)
    if (viewRecord?.id === record.id) setViewRecord(null)
    setNotice('Catatan getah berhasil dihapus.')
  }

  function setBag(index, value) {
    setForm((current) => ({ ...current, bags: current.bags.map((bag, bagIndex) => bagIndex === index ? formatKgInput(value) : bag) }))
  }

  return <div className="mx-auto max-w-6xl px-4 py-6 md:px-8 md:py-10">
    <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div>
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-gold-600">Ruang kerja pemilik</p>
        <h1 className="mt-1 font-display text-3xl text-plantation-950">{activeSection === 'rubber' ? 'Getah' : 'Sawit'}</h1>
        <p className="mt-2 max-w-2xl text-sm text-ink-500">{activeSection === 'rubber' ? 'Catat berat tiap karung, penjualan pabrik, dan pembagian hasil getah.' : 'Catat hasil buah sawit, pengeluaran, upah pengurus, dan pembagian hasil sawit.'}</p>
      </div>
      {activeSection === 'rubber' && !formOpen && <button type="button" className="btn-primary" onClick={openCreate}><Plus size={17} /> Catat getah</button>}
    </header>

    <section className="mb-5 flex flex-wrap items-end gap-3 rounded-xl border border-ink-900/10 bg-white px-4 py-3"><label className="min-w-52 flex-1 text-xs font-medium text-ink-600">Nama pengurus untuk laporan Getah dan Sawit<input className="input mt-1" value={managerName} onChange={(event) => setManagerName(event.target.value)} placeholder="Nama pengurus" /></label><button type="button" className="btn-ghost" onClick={() => { const value = managerName.trim(); if (value) window.localStorage.setItem('kebunkas_rubber_manager_name', value); else window.localStorage.removeItem('kebunkas_rubber_manager_name'); setManagerName(value || 'Pengurus (nama belum diisi)'); setNotice('Nama pengurus laporan disimpan di perangkat ini.') }}>Simpan nama</button></section>

    {notice && <div role="status" className="mb-5 flex items-center justify-between gap-3 rounded-xl border border-plantation-700/15 bg-plantation-700/5 px-4 py-3 text-sm text-plantation-900"><span className="flex items-center gap-2"><Check size={16} />{notice}</span><button type="button" onClick={() => setNotice('')} aria-label="Tutup pemberitahuan"><X size={16} /></button></div>}

    {activeSection === 'rubber' ? <section className="mb-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
      <SummaryCard icon={<Droplets size={18} />} label="Jumlah catatan" value={records.length.toLocaleString('id-ID')} detail="Semua catatan getah" />
      <SummaryCard icon={<Scale size={18} />} label="Berat total" value={kg(totalWeight)} detail="Akumulasi semua karung" />
      <SummaryCard icon={<Scale size={18} />} label="Berat bersih" value={kg(totalNetWeight)} detail="Sesudah potongan dan pembulatan" />
      <SummaryCard icon={<CalendarDays size={18} />} label="Catatan hari ini" value={todayRecords.length.toLocaleString('id-ID')} detail={kg(todayRecords.reduce((sum, item) => sum + Number(item.totalWeightKg || 0), 0))} />
      <SummaryCard icon={<CircleDollarSign size={18} />} label="Total bersih pembagian" value={formatRupiah(totalFactoryNetIncome)} detail="Akumulasi penjualan pabrik setelah pengeluaran" accent />
    </section> : <section className="mb-6 grid gap-3 sm:grid-cols-2"><SummaryCard icon={<Scale size={18} />} label={`Hasil sawit · ${formatShortDate(reportDate)}`} value={formatRupiah(palm.gross)} detail="Buah, brondol, dan ketek" /><SummaryCard icon={<CircleDollarSign size={18} />} label="Hasil akhir sawit" value={formatRupiah(palm.net)} detail={`Setelah pengeluaran dan upah ${managerName} ${formatRupiah(palm.managerWage)}`} accent /></section>}

    <nav className="card mb-4 grid grid-cols-2 gap-2 p-2" role="tablist" aria-label="Pilih jenis laporan">
      {[
        { id: 'rubber', label: 'Getah', detail: 'Catatan, penjualan, dan laporan', icon: <Droplets size={18} /> },
        { id: 'palm', label: 'Sawit', detail: 'Hasil, pemakaian, dan pembagian', icon: <Scale size={18} /> },
      ].map((tab) => <button key={tab.id} type="button" role="tab" aria-selected={activeSection === tab.id} aria-controls={`rubber-panel-${tab.id}`} onClick={() => setActiveSection(tab.id)} className={`flex min-h-[4.25rem] items-center gap-3 rounded-xl px-4 py-3 text-left transition ${activeSection === tab.id ? 'bg-plantation-950 text-white shadow-sm' : 'text-ink-600 hover:bg-paper-100'}`}><span className={activeSection === tab.id ? 'text-gold-300' : 'text-plantation-700'}>{tab.icon}</span><span className="min-w-0 flex-1"><span className="block text-sm font-semibold">{tab.label}</span><span className={`mt-0.5 block text-[11px] ${activeSection === tab.id ? 'text-white/60' : 'text-ink-400'}`}>{tab.detail}</span></span></button>)}
    </nav>

    {activeSection === 'rubber' && <nav className="mb-5 flex flex-wrap gap-2" role="tablist" aria-label="Bagian Getah">
      {[
        { id: 'records', label: 'Catatan getah', icon: <Droplets size={15} /> },
        { id: 'factory', label: 'Penjualan pabrik', icon: <CircleDollarSign size={15} /> },
        { id: 'report', label: 'Laporan Getah', icon: <Download size={15} /> },
      ].map((tab) => <button key={tab.id} type="button" role="tab" aria-selected={activeRubberSection === tab.id} onClick={() => setActiveRubberSection(tab.id)} className={`inline-flex min-h-10 items-center gap-2 rounded-full border px-4 py-2 text-sm font-medium transition ${activeRubberSection === tab.id ? 'border-plantation-800 bg-plantation-800 text-white' : 'border-ink-900/10 bg-white text-ink-600 hover:bg-paper-100'}`}>{tab.icon}{tab.label}</button>)}
    </nav>}

    {activeSection === 'rubber' && activeRubberSection === 'factory' && <div id="rubber-panel-factory" role="tabpanel" className="space-y-6">
    <section className="card mb-6 overflow-hidden">
      <div className="border-b border-ink-900/8 px-5 py-4 sm:px-6"><div className="flex items-start gap-3"><span className="flex h-10 w-10 items-center justify-center rounded-xl bg-gold-400/15 text-gold-600"><CircleDollarSign size={18} /></span><div><h2 className="font-display text-lg text-plantation-950">Penjualan getah di pabrik</h2><p className="mt-1 text-xs text-ink-500">Masukkan berat dan harga; pengeluaran lain otomatis mengurangi hasil penjualan.</p></div></div></div>
      <form onSubmit={saveFactorySale} className="space-y-4 p-5 sm:p-6">
        <div className="grid gap-3 sm:grid-cols-3">
          <Field label="Tanggal"><input type="date" className="input" value={factoryForm.date} onChange={(e) => setFactoryForm({ ...factoryForm, date: e.target.value })} required /></Field>
          <Field label="Total berat di pabrik (kg)"><input inputMode="decimal" className="input" value={factoryForm.weightKg} onChange={(e) => setFactoryForm({ ...factoryForm, weightKg: formatKgInput(e.target.value) })} placeholder="Contoh: 1.250" required /></Field>
          <Field label="Harga jual per kg (Rp)"><input inputMode="numeric" className="input" value={factoryForm.pricePerKg} onChange={(e) => setFactoryForm({ ...factoryForm, pricePerKg: formatRupiahInput(e.target.value) })} placeholder="Contoh: 12.000" required /></Field>
        </div>
        <div className="rounded-xl bg-paper-50 p-4"><div className="mb-3 flex flex-wrap items-center justify-between gap-2"><div><h3 className="text-sm font-semibold text-plantation-950">Pengeluaran / pemakaian lainnya</h3><p className="mt-1 text-xs text-ink-500">Setiap nominal dipotong dari penjualan pabrik.</p></div><button type="button" className="btn-ghost !min-h-9 !px-3 !py-2 text-xs" onClick={() => setFactoryForm((f) => ({ ...f, expenses: [...f.expenses, { description: '', amount: '' }] }))}><Plus size={15} /> Tambah pengeluaran</button></div>
          {factoryForm.expenses.length === 0 ? <p className="text-xs text-ink-400">Belum ada pengeluaran tambahan.</p> : <div className="space-y-2">{factoryForm.expenses.map((expense, i) => <div key={i} className="grid gap-2 sm:grid-cols-[1fr_1fr_auto]"><input className="input" aria-label="Nama pengeluaran" placeholder="Contoh: ongkos angkut" value={expense.description} onChange={(e) => setFactoryForm((f) => ({ ...f, expenses: f.expenses.map((x, j) => j === i ? { ...x, description: e.target.value } : x) }))} required /><input className="input" inputMode="numeric" aria-label="Nominal pengeluaran" placeholder="Nominal (Rp)" value={expense.amount} onChange={(e) => setFactoryForm((f) => ({ ...f, expenses: f.expenses.map((x, j) => j === i ? { ...x, amount: formatRupiahInput(e.target.value) } : x) }))} required /><button type="button" className="btn-ghost !min-h-10 !px-3" onClick={() => setFactoryForm((f) => ({ ...f, expenses: f.expenses.filter((_, j) => j !== i) }))} aria-label="Hapus pengeluaran"><Trash2 size={16} /></button></div>)}</div>}
        </div>
        <div className="grid gap-2 rounded-xl bg-plantation-950 p-4 text-white sm:grid-cols-3"><CalcLine label="Berat × harga jual" value={formatRupiah(factoryGross)} /><CalcLine label="Total pengeluaran" value={`− ${formatRupiah(factoryExpenseTotal)}`} /><CalcLine label="Hasil bersih diterima" value={formatRupiah(factoryGross - factoryExpenseTotal)} highlight /></div>
        {factoryError && <p role="alert" className="text-sm text-red-700">{factoryError}</p>}<div className="flex flex-wrap justify-end gap-2">{editingFactorySaleId && <button type="button" className="btn-ghost" onClick={cancelFactorySaleEdit}>Batal edit</button>}<button type="submit" className="btn-primary"><Check size={16} /> {editingFactorySaleId ? 'Simpan perubahan' : 'Simpan penjualan pabrik'}</button></div>
      </form>
      <div className="flex flex-wrap items-center justify-between gap-3 border-y border-ink-900/8 bg-paper-50/70 px-5 py-3 sm:px-6"><div><p className="text-xs font-medium text-ink-500">Riwayat penjualan pada</p><p className="mt-0.5 text-sm font-semibold text-plantation-950">{formatShortDate(selectedFactoryDate)} <span className="font-normal text-ink-500">· {dailyFactorySales.length} catatan</span></p><p className="mt-1 text-[11px] text-ink-400">Semua riwayat: {rubberFactorySales.length} catatan pada {factorySaleDates.length} tanggal</p></div><div className="flex flex-wrap items-center gap-2">{factorySaleDates.length > 0 && <label className="text-xs text-ink-500">Tanggal berisi data <select className="input mt-1 !min-h-9 !w-auto py-1.5 text-xs" value={factorySaleDates.includes(selectedFactoryDate) ? selectedFactoryDate : ''} onChange={(event) => event.target.value && setSelectedFactoryDate(event.target.value)}><option value="">Pilih tanggal</option>{factorySaleDates.map((date) => <option key={date} value={date}>{formatShortDate(date)}</option>)}</select></label>}<DateNavigator date={selectedFactoryDate} today={today} onChange={setSelectedFactoryDate} /></div></div>
      <div className="table-scroll overflow-x-auto"><table className="w-full min-w-[900px]"><thead><tr><th className="table-head">Tanggal</th><th className="table-head text-right">Berat</th><th className="table-head text-right">Harga/kg</th><th className="table-head text-right">Penjualan</th><th className="table-head">Pengeluaran / pemakaian</th><th className="table-head text-right">Hasil bersih</th><th className="table-head">Aksi</th></tr></thead><tbody>{dailyFactorySales.map((sale) => <tr key={sale.id}><td className="table-cell">{formatShortDate(factorySaleDate(sale))}</td><td className="table-cell text-right">{kg(sale.weightKg)}</td><td className="table-cell text-right">{formatRupiah(sale.pricePerKg)}</td><td className="table-cell text-right">{formatRupiah(saleGrossAmount(sale))}</td><td className="table-cell text-xs">{sale.expenses?.length ? sale.expenses.map((x) => `${x.description}: ${formatRupiah(x.amount)}`).join(' · ') : '—'}</td><td className="table-cell text-right font-semibold text-plantation-900">{formatRupiah(saleNetAmount(sale))}</td><td className="table-cell"><div className="flex items-center gap-1"><button type="button" className="rounded-lg p-2 text-plantation-800 hover:bg-plantation-50" aria-label="Edit riwayat pemakaian getah" title="Edit penjualan dan pemakaian" onClick={() => editFactorySale(sale)}><Pencil size={16} /></button><button type="button" className="rounded-lg p-2 text-ink-400 hover:bg-red-50 hover:text-red-700" aria-label="Hapus penjualan pabrik ini" onClick={() => { if (window.confirm('Hapus catatan penjualan pabrik ini?')) deleteRubberFactorySale(sale.id) }}><Trash2 size={16} /></button></div></td></tr>)}</tbody>{dailyFactorySales.length > 0 && <tfoot><tr className="bg-paper-100/80"><td colSpan={3} className="table-cell font-semibold">Total tanggal ini · {dailyFactorySales.length} catatan</td><td className="table-cell text-right font-semibold">{formatRupiah(factoryDayGross)}</td><td className="table-cell text-right font-semibold">− {formatRupiah(factoryDayExpenses)}</td><td className="table-cell text-right font-semibold text-plantation-900">{formatRupiah(factoryDayNet)}</td><td /></tr></tfoot>}</table>{!dailyFactorySales.length && <p className="px-5 py-8 text-center text-sm text-ink-500">Belum ada penjualan pabrik pada tanggal ini.</p>}</div>
    </section>
    </div>}

    {activeSection === 'rubber' && activeRubberSection === 'report' && <div id="rubber-panel-report" role="tabpanel" className="space-y-6">
    <section className="card mb-6 overflow-hidden">
      <div className="border-b border-ink-900/8 px-5 py-4 sm:px-6"><div className="flex items-start gap-3"><span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gold-400/15 text-gold-600"><Download size={18} /></span><div><h2 className="font-display text-lg text-plantation-950">Laporan Getah · Kebun Pal 6</h2><p className="mt-1 text-xs text-ink-500">Pilih tanggal untuk melihat pembelian, penjualan pabrik, biaya, upah, pembagian, dan PDF Getah.</p></div></div></div>
      <div className="grid gap-4 p-5 sm:p-6 lg:grid-cols-[1fr_auto] lg:items-end">
        <div><Field label="Tanggal laporan"><input type="date" className="input" value={reportDate} onChange={(event) => event.target.value && setReportDate(event.target.value)} /></Field><div className="mt-2"><DateNavigator date={reportDate} today={today} onChange={setReportDate} allowFuture /></div></div>
        <div className="flex flex-col gap-3 lg:min-w-64 lg:items-end">
          <div className="grid gap-2 text-left sm:grid-cols-2 lg:min-w-[26rem]">
            <div className="rounded-xl bg-paper-50 px-3 py-2.5"><p className="text-[11px] text-ink-500">Pembelian getah dibayar · bagian 1/2</p><p className="mt-0.5 font-display text-lg text-plantation-950">{formatRupiah(exportPurchasePaid)}</p><p className="text-[10px] text-ink-400">Total kotor {formatRupiah(exportPurchaseTotal)}</p></div>
            <div className="rounded-xl bg-paper-50 px-3 py-2.5"><p className="text-[11px] text-ink-500">Total bersih pembagian getah</p><p className="mt-0.5 font-display text-lg text-plantation-950">{formatRupiah(exportFactoryNet)}</p></div>
          </div>
          <div className="flex flex-wrap gap-2"><button type="button" disabled={!exportAvailable} className="btn-ghost disabled:cursor-not-allowed disabled:opacity-50" onClick={() => exportCsv(exportRecords, exportFactorySales, reportDate)}><FileSpreadsheet size={16} /> CSV Getah</button><button type="button" disabled={!exportRecords.length && !exportFactorySales.length} className="btn-primary disabled:cursor-not-allowed disabled:opacity-50" onClick={() => exportPdf(exportRecords, exportFactorySales, reportDate)}><FileText size={16} /> Unduh PDF Getah</button></div>
        </div>
      </div>
      <div className="px-5 pb-5 sm:px-6 sm:pb-6">
        <div className="mb-3"><h3 className="font-display text-lg text-plantation-950">Pembagian hasil bersih getah · {formatShortDate(reportDate)}</h3><p className="mt-1 text-xs text-ink-500">Upah pengurus {managerName} 10% dihitung dari hasil pabrik setelah pemakaian utama. Sisa hasil akhir dibagi rata untuk Andi dan Pendi.</p></div>
        <div className="mb-4 rounded-xl bg-paper-50 p-4"><div className="space-y-2"><CalcLine label="Penjualan kotor pabrik" value={formatRupiah(exportFactoryDistribution.gross)} dark /><CalcLine label="Pemakaian utama" value={`− ${formatRupiah(exportFactoryDistribution.primaryUse)}`} dark /><CalcLine label="Pembelian getah hari ini · bagian 1/2 yang dibayar" value={`− ${formatRupiah(exportFactoryDistribution.purchaseTotal)}`} dark /><CalcLine label="Dasar upah (hasil - pemakaian utama - pembayaran getah)" value={formatRupiah(exportFactoryDistribution.wageBase)} dark /><CalcLine label={`Upah pengurus · ${managerName} (10%)`} value={`− ${formatRupiah(exportFactoryDistribution.managerWage)}`} dark /><CalcLine label="Pemakaian tambahan" value={exportFactoryDistribution.additionalUseTotal > 0 ? `− ${formatRupiah(exportFactoryDistribution.additionalUseTotal)}` : formatRupiah(0)} dark /><div className="border-t border-ink-900/10 pt-2"><CalcLine label="Hasil akhir getah" value={formatRupiah(exportFactoryNet)} dark strong /></div></div></div>
        <div className="table-scroll overflow-x-auto"><table className="w-full min-w-[420px]"><thead><tr><th className="table-head">Penerima</th><th className="table-head">Bagian</th><th className="table-head text-right">Nominal</th></tr></thead><tbody>
          {distribution.map((item) => <tr key={item.name}><td className="table-cell font-medium">{item.name}</td><td className="table-cell">{item.basis}</td><td className="table-cell text-right font-semibold">{formatRupiah(item.amount)}</td></tr>)}
        </tbody></table></div>

      </div>
    </section>
    </div>}

    {activeSection === 'palm' && <div id="rubber-panel-palm" role="tabpanel" className="space-y-6">
      <section className="card mb-6 overflow-hidden">
        <div className="border-b border-ink-900/8 px-5 py-4 sm:px-6"><div className="flex items-start gap-3"><span className="flex h-10 w-10 items-center justify-center rounded-xl bg-plantation-700/10 text-plantation-800"><Scale size={18} /></span><div><h2 className="font-display text-lg text-plantation-950">Sawit · Kebun Pal 6</h2><p className="mt-1 text-xs text-ink-500">Catat hasil, pengeluaran, upah pengurus, pembagian, dan unduh PDF sawit saja.</p></div></div></div>
        <div className="grid gap-4 border-b border-ink-900/8 p-5 sm:p-6 lg:grid-cols-[1fr_auto] lg:items-end">
          <div><Field label="Tanggal laporan sawit"><input type="date" className="input" value={reportDate} onChange={(event) => event.target.value && setReportDate(event.target.value)} /></Field><div className="mt-2"><DateNavigator date={reportDate} today={today} onChange={setReportDate} allowFuture /></div></div>
          <div className="flex flex-wrap gap-2"><button type="button" disabled={!palmReports[reportDate] && !palmHasData} className="btn-ghost disabled:cursor-not-allowed disabled:opacity-50" onClick={() => exportPalmCsv(reportDate, palmReport)}><FileSpreadsheet size={16} /> CSV Sawit</button><button type="button" disabled={!palmReports[reportDate] && !palmHasData} className="btn-primary disabled:cursor-not-allowed disabled:opacity-50" onClick={() => exportPalmPdf(reportDate, palmReport)}><FileText size={16} /> Unduh PDF Sawit</button></div>
        </div>
      {!palmFormOpen && <div className="px-5 pt-5 sm:px-6"><button type="button" className="btn-primary" onClick={() => setPalmFormOpen(true)}><Plus size={16} /> Input laporan sawit</button></div>}
      {palmFormOpen && <div className="border-y border-ink-900/8 bg-paper-50/50 px-5 py-5 sm:px-6">
        <div className="mb-4 flex flex-wrap items-end justify-between gap-2"><div><h3 className="font-display text-lg text-plantation-950">Hasil sawit · Kebun Pal 6</h3><p className="mt-1 text-xs text-ink-500">Masukkan berat bersih dan harga per kg. Hasil tiap jenis dihitung otomatis untuk tanggal laporan.</p></div><span className="text-[11px] text-ink-400">{palmReports[reportDate] ? 'Laporan tanggal ini sudah tersimpan' : 'Perubahan belum disimpan'}</span></div>
        <div className="table-scroll overflow-x-auto"><table className="w-full min-w-[720px]"><thead><tr><th className="table-head">Jenis hasil</th><th className="table-head text-right">Berat (kg)</th><th className="table-head text-right">Harga/kg (Rp)</th><th className="table-head text-right">Jumlah hasil (Rp)</th></tr></thead><tbody>
          {[
            { name: 'Buah', kgKey: 'fruitKg', priceKey: 'fruitPricePerKg', item: palm.yields[0] },
            { name: 'Brondol', kgKey: 'brondolanKg', priceKey: 'brondolanPricePerKg', item: palm.yields[1] },
            { name: 'Ketek', kgKey: 'ketekKg', priceKey: 'ketekPricePerKg', item: palm.yields[2] },
          ].map((row) => <tr key={row.name}><td className="table-cell font-medium">{row.name}</td><td className="table-cell"><input className="input text-right" inputMode="decimal" aria-label={`Berat ${row.name} kg`} placeholder="0" value={palmReport[row.kgKey]} onChange={(event) => updatePalmReport({ [row.kgKey]: formatKgInput(event.target.value) })} /></td><td className="table-cell"><input className="input text-right" inputMode="numeric" aria-label={`Harga ${row.name} per kg`} placeholder="0" value={palmReport[row.priceKey]} onChange={(event) => updatePalmReport({ [row.priceKey]: formatRupiahInput(event.target.value) })} /></td><td className="table-cell text-right font-medium">{formatRupiah(row.item.total)}</td></tr>)}
        </tbody><tfoot><tr className="bg-paper-100/70"><td colSpan={3} className="table-cell font-semibold">Total hasil sawit</td><td className="table-cell text-right font-semibold">{formatRupiah(palm.gross)}</td></tr></tfoot></table></div>
        <div className="mt-5"><div className="mb-3 flex flex-wrap items-center justify-between gap-2"><div><h4 className="text-sm font-semibold text-plantation-950">Pengeluaran sawit</h4><p className="mt-1 text-xs text-ink-500">Pengeluaran pertama menjadi pemakaian utama untuk dasar upah; sisanya mengurangi hasil akhir.</p></div><button type="button" className="btn-ghost !min-h-9 !px-3 !py-2 text-xs" onClick={() => updatePalmReport({ expenses: [...palmExpenseInputs, { description: '', amount: '' }] })}><Plus size={15} /> Tambah pengeluaran</button></div>
          <div className="table-scroll overflow-x-auto"><table className="w-full min-w-[520px]"><thead><tr><th className="table-head">Keperluan</th><th className="table-head text-right">Nominal (Rp)</th><th className="table-head">Aksi</th></tr></thead><tbody>
            {palmExpenseInputs.length ? palmExpenseInputs.map((expense, index) => <tr key={index}><td className="table-cell"><input className="input" aria-label="Keperluan pengeluaran sawit" placeholder="Contoh: upah, pupuk, transport" value={expense.description} onChange={(event) => updatePalmReport({ expenses: palmExpenseInputs.map((item, itemIndex) => itemIndex === index ? { ...item, description: event.target.value } : item) })} /></td><td className="table-cell"><input className="input text-right" inputMode="numeric" aria-label="Nominal pengeluaran sawit" placeholder="0" value={expense.amount} onChange={(event) => updatePalmReport({ expenses: palmExpenseInputs.map((item, itemIndex) => itemIndex === index ? { ...item, amount: formatRupiahInput(event.target.value) } : item) })} /></td><td className="table-cell"><button type="button" className="rounded-lg p-2 text-ink-400 hover:bg-red-50 hover:text-red-700" aria-label={`Hapus pengeluaran ${index + 1}`} onClick={() => updatePalmReport({ expenses: palmExpenseInputs.filter((_, itemIndex) => itemIndex !== index) })}><Trash2 size={16} /></button></td></tr>) : <tr><td colSpan={3} className="table-cell py-5 text-center text-sm text-ink-400">Belum ada pengeluaran untuk tanggal ini.</td></tr>}
          </tbody><tfoot><tr className="bg-paper-100/70"><td className="table-cell font-semibold">Total pengeluaran</td><td className="table-cell text-right font-semibold">{formatRupiah(palm.expenseTotal)}</td><td /></tr></tfoot></table></div>
        </div>
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-plantation-950 px-4 py-3 text-white"><span className="text-sm text-white/75">Hasil akhir sawit setelah pengeluaran dan upah {managerName} 10% ({formatRupiah(palm.managerWage)})</span><strong className="font-display text-xl">{formatRupiah(palm.net)}</strong></div>
        <div className="mt-4 flex justify-end"><button type="button" className="btn-primary" onClick={savePalmReport}><Check size={16} /> Simpan laporan sawit</button></div>
      </div>}
      <div className="border-t border-ink-900/8 px-5 py-5 sm:px-6">
        <div className="mb-3"><h3 className="font-display text-lg text-plantation-950">Riwayat sawit · Kebun Pal 6</h3><p className="mt-1 text-xs text-ink-500">Pilih tanggal untuk membuka laporan, atau unduh PDF per tanggal.</p></div>
        <div className="table-scroll overflow-x-auto"><table className="w-full min-w-[760px]"><thead><tr><th className="table-head">Tanggal</th><th className="table-head text-right">Hasil kotor</th><th className="table-head text-right">Pengeluaran</th><th className="table-head text-right">Hasil bersih</th><th className="table-head">Aksi</th></tr></thead><tbody>
          {savedPalmDates.length ? savedPalmDates.map((date) => { const item = calculatePalmReport(palmReports[date]); return <tr key={date}><td className="table-cell font-medium">{formatShortDate(date)}</td><td className="table-cell text-right">{formatRupiah(item.gross)}</td><td className="table-cell text-right">{formatRupiah(item.expenseTotal)}</td><td className="table-cell text-right font-semibold">{formatRupiah(item.net)}</td><td className="table-cell"><div className="flex gap-2"><button type="button" className="btn-ghost !min-h-8 !px-3 !py-1.5 text-xs" onClick={() => setPalmViewDate(date)}><Eye size={14} /> Lihat</button><button type="button" className="btn-ghost !min-h-8 !px-3 !py-1.5 text-xs" onClick={() => exportPalmPdf(date, palmReports[date])}><FileText size={14} /> PDF</button><button type="button" className="btn-ghost !min-h-8 !px-3 !py-1.5 text-xs text-red-700 hover:bg-red-50" onClick={() => deletePalmReport(date)} aria-label={`Hapus laporan sawit ${formatShortDate(date)}`}><Trash2 size={14} /> Hapus</button></div></td></tr> }) : <tr><td colSpan={5} className="table-cell py-6 text-center text-sm text-ink-500">Belum ada laporan sawit tersimpan.</td></tr>}
        </tbody></table></div>
      </div>
      <div className="border-t border-ink-900/8 px-5 py-5 sm:px-6">
        <div className="mb-4"><h3 className="font-display text-lg text-plantation-950">Rekap berat bersih sawit</h3><p className="mt-1 text-xs text-ink-500">Total kg hasil panen dan hasil bersih rupiah dari laporan tersimpan pada rentang yang dipilih.</p></div>
        <div className="mb-4 grid gap-3 sm:grid-cols-[1fr_1fr_auto_auto] sm:items-end"><Field label="Dari tanggal"><input type="date" className="input" value={palmRangeStart} onChange={(event) => setPalmRangeStart(event.target.value)} /></Field><Field label="Sampai tanggal"><input type="date" className="input" value={palmRangeEnd} onChange={(event) => setPalmRangeEnd(event.target.value)} /></Field><div className="rounded-xl bg-plantation-950 px-4 py-3 text-white"><p className="text-xs text-white/65">Total berat bersih</p><p className="mt-1 font-display text-xl">{kg(palmRangeNetKg)}</p></div><div className="rounded-xl bg-plantation-700/8 px-4 py-3 text-plantation-950"><p className="text-xs text-ink-500">Hasil akhir bersih</p><p className="mt-1 font-display text-xl">{formatRupiah(palmRangeNetAmount)}</p></div></div>
        {!palmRangeValid ? <p className="py-5 text-sm text-red-700">Tanggal awal harus sebelum atau sama dengan tanggal akhir.</p> : <div className="table-scroll overflow-x-auto"><table className="w-full min-w-[920px]"><thead><tr><th className="table-head">Tanggal</th><th className="table-head text-right">Buah</th><th className="table-head text-right">Brondol</th><th className="table-head text-right">Ketek</th><th className="table-head text-right">Total berat bersih</th><th className="table-head">Keterangan</th><th className="table-head text-right">Hasil akhir bersih</th></tr></thead><tbody>{palmRangeRows.length ? palmRangeRows.map(({ date, report, netKg, note }) => <tr key={date}><td className="table-cell">{formatShortDate(date)}</td><td className="table-cell text-right">{kg(report.yields[0].quantity)}</td><td className="table-cell text-right">{kg(report.yields[1].quantity)}</td><td className="table-cell text-right">{kg(report.yields[2].quantity)}</td><td className="table-cell text-right font-semibold text-plantation-800">{kg(netKg)}</td><td className="table-cell">{note || 'Tidak ada pengeluaran tercatat'}</td><td className="table-cell text-right font-medium">{formatRupiah(report.net)}</td></tr>) : <tr><td colSpan={7} className="table-cell py-8 text-center text-ink-500">Tidak ada laporan sawit tersimpan pada rentang tanggal ini.</td></tr>}</tbody>{palmRangeRows.length > 0 && <tfoot><tr className="bg-paper-100/80"><td colSpan={4} className="table-cell font-semibold">Total · {palmRangeRows.length} tanggal</td><td className="table-cell text-right font-semibold text-plantation-800">{kg(palmRangeNetKg)}</td><td className="table-cell" /><td className="table-cell text-right font-semibold">{formatRupiah(palmRangeNetAmount)}</td></tr></tfoot>}</table></div>}
      </div>
        <div className="mt-6"><h3 className="mb-3 font-display text-lg text-plantation-950">Pembagian hasil bersih sawit · {formatShortDate(reportDate)}</h3><div className="mb-3 rounded-xl bg-paper-50 p-4"><div className="space-y-2"><CalcLine label="Total hasil sawit" value={formatRupiah(palm.gross)} dark /><CalcLine label="Pemakaian utama" value={`− ${formatRupiah(palm.primaryUse)}`} dark /><CalcLine label="Dasar upah" value={formatRupiah(palm.wageBase)} dark /><CalcLine label={`Upah pengurus · ${managerName} (10%)`} value={`− ${formatRupiah(palm.managerWage)}`} dark /><CalcLine label="Pemakaian tambahan" value={palm.additionalUseTotal > 0 ? `− ${formatRupiah(palm.additionalUseTotal)}` : formatRupiah(0)} dark /><div className="border-t border-ink-900/10 pt-2"><CalcLine label="Hasil akhir sawit" value={formatRupiah(palm.net)} dark strong /></div></div></div><div className="mb-3 flex items-center justify-between rounded-xl bg-plantation-700/8 px-4 py-3 font-semibold text-plantation-950"><span>Total bersih pembagian sawit</span><span>{formatRupiah(palm.net)}</span></div><div className="table-scroll overflow-x-auto"><table className="w-full min-w-[420px]"><thead><tr><th className="table-head">Penerima</th><th className="table-head">Pembagian</th><th className="table-head text-right">Nominal</th></tr></thead><tbody>{incomeDistribution(palm.net, palm.managerWage, 'hasil bersih sawit').map((item) => <tr key={item.name}><td className="table-cell font-medium">{item.name}</td><td className="table-cell">{item.basis}</td><td className="table-cell text-right font-semibold">{formatRupiah(item.amount)}</td></tr>)}</tbody></table></div></div>      </section>
    </div>}

    {activeSection === 'rubber' && activeRubberSection === 'records' && <div id="rubber-panel-rubber" role="tabpanel" className="space-y-6">
    {formOpen && <section className="card mb-6 overflow-hidden">
      <div className="flex items-start justify-between gap-4 border-b border-ink-900/8 px-5 py-4 sm:px-6">
        <div><p className="text-xs font-semibold uppercase tracking-[0.14em] text-gold-600">{editingId ? 'Perbarui catatan' : 'Catatan baru'}</p><h2 className="mt-1 font-display text-xl text-plantation-950">Data getah</h2></div>
        <button type="button" className="btn-ghost !min-h-9 !px-3 !py-2 text-xs" onClick={() => { setFormOpen(false); setFormError('') }}><X size={15} /> Tutup</button>
      </div>
      <form onSubmit={save} className="space-y-5 p-5 sm:p-6">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Nama *"><input className="input" value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} placeholder="Contoh: Ani" autoFocus required /></Field>
          <Field label="Tanggal *"><input type="date" className="input" value={form.date} onChange={(event) => setForm({ ...form, date: event.target.value })} required /></Field>
        </div>

        <div className="rounded-2xl border border-plantation-900/10 bg-paper-50/70 p-4 sm:p-5">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div><h3 className="font-semibold text-plantation-950">Berat per karung</h3><p className="mt-1 text-xs text-ink-500">Masukkan berat satu per satu; jumlahnya dihitung otomatis.</p></div>
            <button type="button" className="btn-ghost !min-h-9 !px-3 !py-2 text-xs" onClick={() => setForm((current) => ({ ...current, bags: [...current.bags, ''] }))}><Plus size={15} /> Tambah karung</button>
          </div>
          <div className="space-y-3">
            {form.bags.map((weight, index) => <div key={index} className="grid items-end gap-2 sm:grid-cols-[1fr_auto]">
              <Field label={`Berat karung ${index + 1} (kg) *`}><input inputMode="decimal" className="input" value={weight} onChange={(event) => setBag(index, event.target.value)} placeholder="Contoh: 25,5" required /></Field>
              <button type="button" disabled={form.bags.length === 1} className="mb-1 inline-flex h-11 w-11 items-center justify-center rounded-xl text-ink-400 transition hover:bg-red-50 hover:text-red-700 disabled:opacity-30" onClick={() => setForm((current) => ({ ...current, bags: current.bags.filter((_, bagIndex) => bagIndex !== index) }))} aria-label={`Hapus berat karung ${index + 1}`} title="Hapus karung"><Trash2 size={17} /></button>
            </div>)}
          </div>
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-ink-900/8 pt-4 text-sm"><span className="text-ink-500">Jumlah berat semua karung</span><strong className="font-display text-xl text-plantation-950">{kg(previewWeight)}</strong></div>
        </div>

        <div className="grid gap-4 lg:grid-cols-[.7fr_.5fr_1.2fr]">
          <Field label="Harga per kg (Rp) *"><input inputMode="numeric" className="input" value={form.pricePerKg} onChange={(event) => setForm({ ...form, pricePerKg: formatRupiahInput(event.target.value) })} placeholder="Contoh: 12.000" required /><p className="mt-1 text-xs text-ink-500">Harga dimasukkan manual untuk catatan ini.</p></Field>
          <Field label="Potongan berat (%) *"><input type="number" inputMode="decimal" min="0" max="100" step="0.1" className="input" value={form.deductionPercent} onChange={(event) => setForm({ ...form, deductionPercent: event.target.value })} required /><p className="mt-1 text-xs text-ink-500">Default 10%; sesuaikan jika getah basah.</p></Field>
          <div className="rounded-2xl bg-plantation-950 px-4 py-4 text-white sm:px-5">
            <p className="text-xs font-medium text-white/60">Pratinjau perhitungan</p>
            <div className="mt-3 grid gap-2 text-sm sm:grid-cols-2">
              <CalcLine label={`Berat setelah potongan ${Number.isFinite(previewDeductionPercent) ? previewDeductionPercent : 0}%`} value={kg(preview.payableWeight)} />
              <CalcLine label="Harga per kg" value={formatRupiah(parseRupiahInput(form.pricePerKg))} />
              <CalcLine label="Total sebelum dibagi" value={formatRupiah(preview.total)} />
              <CalcLine label="Hasil dibagi dua" value={formatRupiah(preview.half)} highlight />
            </div>
            <p className="mt-3 border-t border-white/10 pt-3 text-[11px] leading-relaxed text-white/55">Potongan dihitung dari berat gabungan, lalu berat bersih dibulatkan ke kg penuh (desimal 0,5 ke atas), dikali harga, dan dibagi dua.</p>
          </div>
        </div>

        {formError && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2.5 text-sm text-red-700">{formError}</p>}
        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-ink-900/8 pt-4"><button type="button" className="btn-ghost" onClick={() => { setFormOpen(false); setFormError('') }}>Batal</button><button type="submit" className="btn-primary"><Check size={16} /> {editingId ? 'Simpan perubahan' : 'Simpan catatan'}</button></div>
      </form>
    </section>}

    <section className="card overflow-hidden">
      <div className="flex flex-wrap items-end justify-between gap-3 border-b border-ink-900/8 px-5 py-4 sm:px-6">
        <div><h2 className="font-display text-xl text-plantation-950">Riwayat getah</h2><p className="mt-1 text-xs text-ink-500">Catatan dipisahkan per tanggal. Pilih hari untuk melihat rinciannya.</p></div>
        <span className="rounded-full bg-plantation-700/8 px-3 py-1.5 text-xs font-medium text-plantation-800">{dailyRecords.length} catatan · {formatShortDate(selectedDate)}</span>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-ink-900/8 bg-paper-50/70 px-5 py-3 sm:px-6"><div><p className="text-xs font-medium text-ink-500">Tanggal yang ditampilkan</p><p className="mt-0.5 text-sm font-semibold text-plantation-950">{formatShortDate(selectedDate)} <span className="font-normal text-ink-500">· {kg(dailyWeight)} kotor · {kg(dailyNetWeight)} bersih</span></p><p className="mt-1 text-[11px] text-ink-400">Semua riwayat: {records.length} catatan pada {recordDates.length} tanggal</p></div><div className="flex flex-wrap items-center gap-2">{recordDates.length > 0 && <label className="text-xs text-ink-500">Tanggal berisi data <select className="input mt-1 !min-h-9 !w-auto py-1.5 text-xs" value={recordDates.includes(selectedDate) ? selectedDate : ''} onChange={(event) => event.target.value && setSelectedDate(event.target.value)}><option value="">Pilih tanggal</option>{recordDates.map((date) => <option key={date} value={date}>{formatShortDate(date)}</option>)}</select></label>}<DateNavigator date={selectedDate} today={today} onChange={setSelectedDate} /></div></div>
      {dailyRecords.length === 0 ? <div className="flex min-h-44 flex-col items-center justify-center px-5 text-center"><span className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-plantation-700/8 text-plantation-700"><Droplets size={22} /></span><h3 className="font-display text-lg text-plantation-950">Belum ada catatan pada tanggal ini</h3><p className="mt-1 max-w-sm text-sm text-ink-500">Riwayat tanggal lain tetap tersimpan. Gunakan navigasi tanggal untuk melihat hari lain.</p>{records.length === 0 && <button type="button" className="btn-primary mt-4" onClick={openCreate}><Plus size={16} /> Catat getah pertama</button>}</div> : <div className="table-scroll overflow-x-auto"><table className="w-full min-w-[1060px]">
        <thead><tr><th className="table-head">No.</th><th className="table-head">Tanggal / nama</th><th className="table-head">Berat per karung</th><th className="table-head text-right">Berat total</th><th className="table-head text-right">Berat bersih</th><th className="table-head text-right">Harga/kg</th><th className="table-head text-right">Total hasil</th><th className="table-head text-right">Bagian ½</th><th className="table-head">Aksi</th></tr></thead>
        <tbody>{dailyRecords.map((record, index) => <tr key={record.id}>
          <td className="table-cell text-ink-500">{index + 1}</td>
          <td className="table-cell"><p className="font-medium text-ink-800">{record.name}</p><p className="mt-1 text-xs text-ink-500">{formatShortDate(record.date)}</p></td>
          <td className="table-cell text-xs text-ink-600">{record.bags.map((weight, bagIndex) => <span key={bagIndex} className="mr-1.5 inline-block whitespace-nowrap rounded-full bg-paper-100 px-2 py-1">{bagIndex + 1}: {kg(weight)}</span>)}</td>
          <td className="table-cell text-right whitespace-nowrap">{kg(record.totalWeightKg)}</td>
          <td className="table-cell text-right whitespace-nowrap"><span className="font-medium text-plantation-800">{kg(record.payableWeightKg)}</span><span className="mt-1 block text-[11px] text-ink-400">bersih · potongan {record.deductionPercent ?? 10}% ({kg(record.deductionKg)})</span></td>
          <td className="table-cell text-right whitespace-nowrap">{formatRupiah(record.pricePerKg)}</td>
          <td className="table-cell text-right font-medium whitespace-nowrap">{formatRupiah(record.totalAmount)}</td>
          <td className="table-cell text-right font-semibold text-plantation-900 whitespace-nowrap">{formatRupiah(record.splitAmount)}</td>
          <td className="table-cell"><div className="flex items-center gap-1"><button type="button" onClick={() => setViewRecord(record)} className="rounded-lg p-2 text-plantation-800 hover:bg-plantation-50" aria-label={`Lihat catatan getah ${record.name}`} title="Lihat detail"><Eye size={16} /></button><button type="button" onClick={() => openEdit(record)} className="rounded-lg p-2 text-ink-500 hover:bg-gold-400/10 hover:text-gold-600" aria-label={`Edit catatan getah ${record.name}`} title="Edit"><Pencil size={16} /></button><button type="button" onClick={() => remove(record)} className="rounded-lg p-2 text-ink-400 hover:bg-red-50 hover:text-red-700" aria-label={`Hapus catatan getah ${record.name}`} title="Hapus"><Trash2 size={16} /></button></div></td>
        </tr>)}</tbody>
        <tfoot><tr className="bg-paper-100/80"><td colSpan={3} className="table-cell font-semibold">Total tanggal ini · {dailyRecords.length} catatan</td><td className="table-cell text-right font-semibold">{kg(dailyWeight)}</td><td className="table-cell text-right font-semibold text-plantation-800">{kg(dailyNetWeight)}</td><td className="table-cell" /><td className="table-cell text-right font-semibold">{formatRupiah(dailyTotal)}</td><td className="table-cell text-right font-semibold text-plantation-900">{formatRupiah(dailyHalf)}</td><td className="table-cell" /></tr></tfoot>
      </table></div>}
    </section>

    <section className="card mb-6 overflow-hidden">
      <div className="border-b border-ink-900/8 px-5 py-4 sm:px-6"><h2 className="font-display text-lg text-plantation-950">Rekap hasil bersih nominal getah</h2><p className="mt-1 text-xs text-ink-500">Pilih rentang tanggal untuk menjumlahkan hasil bersih pabrik setelah pengeluaran, pembelian getah yang dibayar, dan upah pengurus.</p></div>
      <div className="grid gap-3 border-b border-ink-900/8 bg-paper-50/70 p-5 sm:grid-cols-[1fr_1fr_auto] sm:items-end sm:px-6"><Field label="Dari tanggal"><input type="date" className="input" value={rubberRangeStart} onChange={(event) => setRubberRangeStart(event.target.value)} /></Field><Field label="Sampai tanggal"><input type="date" className="input" value={rubberRangeEnd} onChange={(event) => setRubberRangeEnd(event.target.value)} /></Field><div className="rounded-xl bg-plantation-950 px-4 py-3 text-white"><p className="text-xs text-white/65">Total hasil bersih · {rubberRangeRows.length} tanggal</p><p className="mt-1 font-display text-xl">{formatRupiah(rubberRangeNetAmount)}</p></div></div>
      {!rubberRangeValid ? <p className="px-5 py-5 text-sm text-red-700">Tanggal awal harus sebelum atau sama dengan tanggal akhir.</p> : <div className="table-scroll overflow-x-auto"><table className="w-full min-w-[1060px]"><thead><tr><th className="table-head">Tanggal</th><th className="table-head text-right">Berat pabrik</th><th className="table-head text-right">Penjualan kotor</th><th className="table-head text-right">Pengeluaran</th><th className="table-head text-right">Pembelian getah dibayar</th><th className="table-head">Keterangan</th><th className="table-head text-right">Hasil bersih</th></tr></thead><tbody>{rubberRangeRows.length ? rubberRangeRows.map(({ date, sales, distribution, note }) => <tr key={date}><td className="table-cell">{formatShortDate(date)}</td><td className="table-cell text-right">{kg(sales.reduce((sum, sale) => sum + Number(sale.weightKg || 0), 0))}</td><td className="table-cell text-right">{formatRupiah(distribution.gross)}</td><td className="table-cell text-right">{formatRupiah(distribution.expenseTotal)}</td><td className="table-cell text-right">{formatRupiah(distribution.purchaseTotal)}</td><td className="table-cell">{note || 'Tidak ada keterangan tambahan'}</td><td className="table-cell text-right font-semibold text-plantation-800">{formatRupiah(distribution.net)}</td></tr>) : <tr><td colSpan={7} className="table-cell py-8 text-center text-ink-500">Tidak ada data getah pada rentang tanggal ini.</td></tr>}</tbody>{rubberRangeRows.length > 0 && <tfoot><tr className="bg-paper-100/80"><td colSpan={2} className="table-cell font-semibold">Total · {rubberRangeRows.length} tanggal</td><td className="table-cell text-right font-semibold">{formatRupiah(rubberRangeRows.reduce((sum, row) => sum + row.distribution.gross, 0))}</td><td className="table-cell text-right font-semibold">{formatRupiah(rubberRangeRows.reduce((sum, row) => sum + row.distribution.expenseTotal, 0))}</td><td className="table-cell text-right font-semibold">{formatRupiah(rubberRangeRows.reduce((sum, row) => sum + row.distribution.purchaseTotal, 0))}</td><td className="table-cell" /><td className="table-cell text-right font-semibold text-plantation-800">{formatRupiah(rubberRangeNetAmount)}</td></tr></tfoot>}</table></div>}
    </section>

    <section className="card mb-6 flex flex-wrap items-center justify-between gap-4 border-l-4 border-l-gold-500 p-5 sm:p-6">
      <div><p className="text-xs font-semibold uppercase tracking-[0.14em] text-gold-600">Informasi kebun getah</p><h2 className="mt-1 font-display text-xl text-plantation-950">Luas lahan</h2></div>
      <p className="font-display text-3xl font-semibold text-plantation-950">47,92 <span className="text-base font-medium text-ink-500">hektar</span></p>
    </section>
    </div>}

    <Modal open={Boolean(viewRecord)} onClose={() => setViewRecord(null)} title="Detail catatan getah">
      {viewRecord && <div className="space-y-4">
        <div className="rounded-2xl bg-plantation-950 p-4 text-white"><p className="text-xs font-semibold uppercase tracking-[0.14em] text-gold-300">{viewRecord.name}</p><p className="mt-1 font-display text-2xl">Getah · {formatShortDate(viewRecord.date)}</p><p className="mt-2 text-sm text-white/65">{viewRecord.bags.length} karung tercatat</p></div>
        <div className="rounded-xl border border-ink-900/10 p-4"><h3 className="mb-3 text-sm font-semibold text-plantation-950">Rincian berat karung</h3><div className="space-y-2">{viewRecord.bags.map((weight, index) => <CalcLine key={index} label={`Karung ${index + 1}`} value={kg(weight)} dark />)}</div><div className="mt-3 border-t border-ink-900/8 pt-3"><CalcLine label="Jumlah berat" value={kg(viewRecord.totalWeightKg)} dark strong /></div></div>
        <div className="rounded-xl bg-paper-100 p-4"><div className="space-y-2"><CalcLine label={`Potongan ${viewRecord.deductionPercent ?? 10}% · hasil pembulatan`} value={`− ${kg(viewRecord.deductionKg)}`} dark /><CalcLine label="Berat yang dibayar" value={kg(viewRecord.payableWeightKg)} dark /><CalcLine label={`Harga × ${kg(viewRecord.payableWeightKg)}`} value={`${formatRupiah(viewRecord.pricePerKg)}/kg`} dark /><CalcLine label="Total hasil" value={formatRupiah(viewRecord.totalAmount)} dark strong /><div className="mt-3 border-t border-ink-900/10 pt-3"><CalcLine label="Hasil dibagi dua" value={formatRupiah(viewRecord.splitAmount)} dark strong /></div></div></div>
        <div className="flex justify-end"><button type="button" className="btn-primary" onClick={() => { const record = viewRecord; setViewRecord(null); openEdit(record) }}><Pencil size={15} /> Edit catatan</button></div>
      </div>}
    </Modal>
    <Modal open={Boolean(palmViewDate)} onClose={() => setPalmViewDate(null)} title={`Detail laporan sawit${palmViewDate ? ` · ${formatShortDate(palmViewDate)}` : ''}`}>
      {palmViewDate && palmViewed && <div className="space-y-4">
        <div className="table-scroll overflow-x-auto"><table className="w-full min-w-[480px]"><thead><tr><th className="table-head">Jenis hasil</th><th className="table-head text-right">Berat</th><th className="table-head text-right">Harga/kg</th><th className="table-head text-right">Jumlah</th></tr></thead><tbody>{palmViewed.yields.map((item) => <tr key={item.key}><td className="table-cell">{item.name}</td><td className="table-cell text-right">{kg(item.quantity)}</td><td className="table-cell text-right">{formatRupiah(item.pricePerKg)}</td><td className="table-cell text-right">{formatRupiah(item.total)}</td></tr>)}</tbody><tfoot><tr><td colSpan={3} className="table-cell font-semibold">Total hasil sawit</td><td className="table-cell text-right font-semibold">{formatRupiah(palmViewed.gross)}</td></tr></tfoot></table></div>
        <div className="table-scroll overflow-x-auto"><table className="w-full min-w-[360px]"><thead><tr><th className="table-head">Pengeluaran</th><th className="table-head text-right">Nominal</th></tr></thead><tbody>{palmViewed.expenses.length ? palmViewed.expenses.map((item, index) => <tr key={index}><td className="table-cell">{item.description || '—'}</td><td className="table-cell text-right">{formatRupiah(item.amount)}</td></tr>) : <tr><td colSpan={2} className="table-cell text-center text-ink-500">Tidak ada pengeluaran.</td></tr>}</tbody><tfoot><tr><td className="table-cell font-semibold">Hasil bersih sawit</td><td className="table-cell text-right font-semibold">{formatRupiah(palmViewed.net)}</td></tr></tfoot></table></div>
        <div className="flex justify-end"><button type="button" className="btn-primary" onClick={() => { setReportDate(palmViewDate); setPalmViewDate(null); setPalmFormOpen(true) }}><Pencil size={15} /> Edit laporan</button></div>
      </div>}
    </Modal>
  </div>
}

function SummaryCard({ icon, label, value, detail, accent = false }) {
  return <article className="card relative min-w-0 overflow-hidden p-4 sm:p-5"><span className={`absolute inset-x-0 top-0 h-1 ${accent ? 'bg-gold-500' : 'bg-plantation-700'}`} /><div className="flex min-w-0 items-start gap-3"><span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-plantation-700/8 text-plantation-800">{icon}</span><div className="min-w-0 flex-1"><p className="text-xs text-ink-500">{label}</p><p className="mt-1 break-words font-display text-[clamp(1rem,2.2vw,1.25rem)] leading-tight text-plantation-950 [overflow-wrap:anywhere]">{value}</p><p className="mt-1 text-[11px] text-ink-400">{detail}</p></div></div></article>
}

function DateNavigator({ date, today, onChange, allowFuture = false }) {
  return <div className="flex flex-wrap items-center gap-2">
    <button type="button" className="btn-ghost !min-h-9 !rounded-full !px-3 !py-2 text-xs" onClick={() => onChange(shiftDate(date, -1))} aria-label="Tanggal sebelumnya"><ChevronLeft size={16} /><span className="hidden sm:inline">Sebelumnya</span></button>
    <label className="relative"><span className="sr-only">Pilih tanggal</span><input type="date" className="input !min-h-9 !w-auto !rounded-full !px-3 !py-1.5 text-xs" value={date} max={allowFuture ? undefined : today} onChange={(event) => event.target.value && onChange(event.target.value)} /></label>
    <button type="button" className="btn-ghost !min-h-9 !rounded-full !px-3 !py-2 text-xs" onClick={() => onChange(today)} disabled={date === today}>Hari ini</button>
    <button type="button" className="btn-ghost !min-h-9 !rounded-full !px-3 !py-2 text-xs disabled:cursor-not-allowed disabled:opacity-40" onClick={() => onChange(shiftDate(date, 1))} disabled={!allowFuture && date >= today} aria-label="Tanggal berikutnya"><span className="hidden sm:inline">Berikutnya</span><ChevronRight size={16} /></button>
  </div>
}

function Field({ label, children }) { return <label className="block"><span className="label">{label}</span>{children}</label> }
function CalcLine({ label, value, dark = false, strong = false, highlight = false }) { return <div className="flex items-center justify-between gap-3"><span className={`text-xs ${dark ? 'text-ink-500' : 'text-white/65'}`}>{label}</span><span className={`${strong || highlight ? 'font-semibold' : 'font-medium'} ${dark ? 'text-plantation-950' : highlight ? 'text-gold-300' : 'text-white'} text-right text-sm`}>{value}</span></div> }
