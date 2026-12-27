import { cashOutCategory } from './cashOut.js'
import { reportedPurchasePrice, reportedPurchaseTotal } from './purchaseCalculations.js'

const number = (value) => Number(value || 0).toLocaleString('id-ID', { maximumFractionDigits: 2 })
const rupiah = (value) => `Rp ${number(value)}`
const plainPrice = (value) => String(value).replace('.', ',')
const isRecorded = (value) => value !== null && value !== undefined && Number.isFinite(Number(value))

// Teks rekap harian untuk disalin. Hanya membaca data dan menghitung ulang; tidak menyimpan apa pun.
export function buildDailyRecap({ date, transactions, supplierMap = {}, cash, closure }) {
  const rows = transactions
    .filter((item) => item.date === date && item.status !== 'voided')
    .sort((a, b) => String(a.time || '').localeCompare(String(b.time || '')))
    .map((item) => {
      const kind = item.kind || 'buah'
      return {
        kind,
        method: item.paymentMethod,
        unpaid: item.paymentStatus === 'unpaid',
        name: item.name || supplierMap[item.supplierId]?.name || 'Tidak dicatat',
        kg: Number(item.netKg ?? item.weightKg ?? 0),
        price: reportedPurchasePrice(item, supplierMap, kind),
        total: reportedPurchaseTotal(item, supplierMap, kind),
      }
    })
  const transfers = rows.filter((row) => row.method === 'transfer')
  const advances = rows.filter((row) => row.method === 'personal')
  const cashRows = rows.filter((row) => !['transfer', 'personal'].includes(row.method))
  const warnings = []

  const groups = new Map()
  for (const row of cashRows) {
    const key = `${row.kind}|${row.price}`
    const group = groups.get(key) || { kind: row.kind, price: row.price, count: 0, kg: 0, total: 0 }
    group.count += 1
    group.kg += row.kg
    group.total += row.total
    groups.set(key, group)
  }
  const cashIn = Number(cash.initialAmount || 0) + Number(cash.totalTopup || 0) + Number(cash.totalLoanRepayments || 0)
  const purchaseTotal = cashRows.reduce((sum, row) => sum + row.total, 0)
  const loanTotal = cash.loans.reduce((sum, loan) => sum + Number(loan.amount || 0), 0)
  const used = purchaseTotal + loanTotal
  const systemCash = cashIn - used

  const lines = [`${date.split('-').reverse().join('-')}        kas ${number(cashIn)}`, '']
  if (!groups.size) lines.push('0 do dibayar kas')
  for (const group of [...groups.values()].sort((a, b) => b.count - a.count)) {
    lines.push(`${group.count} do${group.kind === 'brondolan' ? '' : ` ${group.kind}`}  ${number(group.kg)} × ${plainPrice(group.price)} = ${number(group.total)}`)
    const direct = group.kg * group.price
    if (Math.abs(direct - group.total) > group.count) warnings.push(`${number(group.kg)} kg × ${plainPrice(group.price)} seharusnya ${rupiah(Math.round(direct))}, tetapi jumlah catatannya ${rupiah(group.total)}.`)
  }
  if (groups.size > 1) lines.push(`total do kas = ${number(purchaseTotal)}`)

  const addPeople = (title, list) => {
    if (!list.length) return
    lines.push('', `${list.length} do ${title}`, ...list.map((row) => `${row.name} = ${number(row.kg)}`))
  }
  addPeople('transfer', transfers)
  addPeople('talangan pribadi', advances)

  const categories = [...new Set(cash.loans.map(cashOutCategory))].sort((a, b) => (b === 'Pinjaman') - (a === 'Pinjaman'))
  for (const category of categories) {
    lines.push('', category.toLowerCase())
    for (const loan of cash.loans.filter((item) => cashOutCategory(item) === category)) {
      const reason = String(loan.reason || '').trim()
      lines.push(`${loan.name || 'Tidak dicatat'}${reason ? ` (${reason})` : ''} = ${number(loan.amount)}`)
    }
  }

  const locked = closure?.status === 'locked'
  const counted = locked && isRecorded(closure.countedCash) ? Number(closure.countedCash) : null
  lines.push('', `total pemakaian = ${number(used)}`, '', `sisa system ${rupiah(systemCash)}`, `sisa admin ${counted === null ? 'belum diinput' : rupiah(counted)}`)

  if (!cash.exists) warnings.push('Kas awal tanggal ini belum diatur, jadi dihitung Rp 0.')
  if (Number(cash.remaining) !== systemCash) warnings.push(`Hitungan ulang ${rupiah(systemCash)} berbeda dengan sisa kas di web ${rupiah(cash.remaining)}.`)
  if (locked && isRecorded(closure.systemCashAtClose) && Number(closure.systemCashAtClose) !== systemCash) warnings.push(`Saat kas ditutup sisa system ${rupiah(closure.systemCashAtClose)}, sekarang ${rupiah(systemCash)}. Kemungkinan ada catatan yang diubah setelah kas ditutup.`)
  if (counted !== null && counted !== systemCash) warnings.push(`Uang admin ${counted > systemCash ? 'lebih' : 'kurang'} ${rupiah(Math.abs(counted - systemCash))} dari system.`)
  if (counted === null) warnings.push(locked ? 'Uang fisik admin tidak tercatat saat kas ditutup.' : 'Kas belum ditutup, jadi uang admin belum diinput.')
  if (systemCash < 0) warnings.push('Sisa system minus. Periksa kas awal, tambahan kas, dan metode pembayaran.')
  const names = (list) => list.map((row) => row.name).join(', ')
  const unknown = cashRows.filter((row) => row.method !== 'cash')
  if (unknown.length) warnings.push(`Metode pembayaran tidak dicatat dan dianggap kas: ${names(unknown)}.`)
  const unpaid = rows.filter((row) => row.unpaid)
  if (unpaid.length) warnings.push(`Masih berstatus belum bayar: ${names(unpaid)}.`)

  return { text: lines.join('\n'), warnings }
}
