// Modal batu bukan pengeluaran kas brondolan. Sebelum perbaikan ini, sistem memotongnya dari sisa kas:
// sekali saat kas ditutup, dan sekali lagi saat owner login (penanda di catatan ikut terhapus).
// Fungsi ini mengembalikan angka penutupan lama saat DITAMPILKAN; catatan asli di database tidak ditimpa.

// Penutupan baru menyimpan nilai ini di `stoneCapitalExcludedFromCash`. Dipakai kolom lama, bukan kolom baru,
// karena trigger database hanya mengizinkan admin mengubah kolom tertentu saat menutup kas.
// `false` juga membuat tab lama yang belum dimuat ulang tidak memotong angkanya lagi.
export const CLOSED_WITHOUT_STONE = false

// Sejak waktu ini setiap penutupan pasti memotong modal batu dan diberi penanda.
const DOUBLE_DEDUCTION_SINCE = Date.parse('2026-10-26T19:12:01+07:00')

// Tanggal ini sudah dikoreksi khusus (lihat DataContext) dan tidak pernah dipotong lagi.
export const STONE_CAPITAL_CORRECTION_DATE = '2026-10-26'

const sumCapital = (items) => items.reduce((sum, item) => sum + Number(item.capitalCost || 0), 0)
const notAfter = (value, limit) => !value || value <= limit

export function correctClosedDay(day, stoneStock, liveRemaining) {
  const systemCash = Number(day.systemCashAtClose)
  const missing = day.systemCashAtClose === null || day.systemCashAtClose === undefined || !Number.isFinite(systemCash)
  if (day.status !== 'locked' || day.date === STONE_CAPITAL_CORRECTION_DATE || missing || day.stoneCapitalExcludedFromCash === CLOSED_WITHOUT_STONE) return day

  const stock = stoneStock.filter((item) => item.date === day.date && Number(item.capitalCost) > 0)
  if (!stock.length) return day
  const atClose = day.closedAt ? stock.filter((item) => notAfter(item.createdAt, day.closedAt)) : stock
  const first = sumCapital(atClose)
  const second = sumCapital(day.closedAt ? atClose.filter((item) => notAfter(item.updatedAt, day.closedAt)) : atClose)

  // Paling pasti: angka penutupan ditambah potongannya sama persis dengan sisa kas hari itu dari catatan transaksi.
  let addBack = [0, first, first + second].find((amount) => systemCash + amount === liveRemaining)
  if (addBack === undefined) {
    // Catatan berubah setelah kas ditutup: pakai penanda. Penutupan lebih lama tidak punya penanda pasti, jadi tidak ditebak.
    if (!day.closedAt || Date.parse(day.closedAt) < DOUBLE_DEDUCTION_SINCE) return first > 0 ? { ...day, stoneCorrectionUnknown: first } : day
    addBack = day.stoneCapitalExcludedFromCash ? first : first + second
  }
  if (!addBack) return day

  const corrected = systemCash + addBack
  const hasCount = day.countedCash !== null && day.countedCash !== undefined && Number.isFinite(Number(day.countedCash))
  return { ...day, systemCashAtClose: corrected, cashDifference: hasCount ? Number(day.countedCash) - corrected : day.cashDifference, stoneCorrection: addBack }
}
