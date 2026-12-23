export function calculateBrondolanNetKg(grossKg, deductionPercent) {
  const gross = Number(grossKg) || 0
  const percent = Number(deductionPercent) || 0
  return Math.max(0, gross - Math.round(gross * percent / 100))
}

// Persen potongan untuk ditampilkan saja; tidak dipakai menghitung kas.
// Persen tersimpan hanya dipakai bila masih cocok dengan beratnya. Selain itu (catatan lama,
// atau berat dikoreksi) dihitung dari berat kotor dan bersih, ditandai "≈".
export function deductionPercentLabel(record) {
  const gross = Number(record.grossKg)
  const net = Number(record.netKg ?? record.weightKg)
  if (!(gross > 0) || !(net > 0) || net > gross) return 'Tidak dicatat'
  const format = (value) => `${value.toLocaleString('id-ID', { maximumFractionDigits: 2 })}%`
  if (typeof record.deductionPercent === 'number' && calculateBrondolanNetKg(gross, record.deductionPercent) === net) return format(record.deductionPercent)
  if (gross === net) return format(0)
  return `≈ ${((gross - net) / gross * 100).toLocaleString('id-ID', { maximumFractionDigits: 1 })}%`
}

// Tarif tambahan per kg untuk pembelian brondolan BARU, disimpan di catatannya.
// Armini dan Harmini orang yang sama; nama berakhiran (Armini) atau (Kojek) ikut aturan ini.
// Catatan lama tidak memakai fungsi ini supaya total dan saldo kas lama tidak bergeser.
export function newPurchaseAdjustment(name, supplierTariff = null) {
  if (supplierTariff !== null && supplierTariff !== undefined && supplierTariff !== '') return Number(supplierTariff) || 0
  return /\bh?armini\b|\(\s*kojek\s*\)/i.test(String(name || '')) ? 10 : null
}

export function reportedPurchasePrice(record, supplierMap = {}, reportKind = 'buah') {
  const name = String(record.name || supplierMap[record.supplierId]?.name || '').trim().toLocaleLowerCase('id-ID')
  const hasRecordedAdjustment = record.priceAdjustmentPerKg !== null
    && record.priceAdjustmentPerKg !== undefined
    && record.priceAdjustmentPerKg !== ''
  const adjustment = reportKind !== 'brondolan'
    ? 0
    : hasRecordedAdjustment ? Number(record.priceAdjustmentPerKg) || 0 : name.includes('harmini') ? 10 : 0
  return Number(record.pricePerKg || 0) + adjustment
}

export function reportedPurchaseTotal(record, supplierMap = {}, reportKind = 'buah') {
  const netKg = Number(record.netKg ?? record.weightKg ?? 0)
  return reportKind === 'brondolan' && Number(record.pricePerKg) > 0
    ? Math.round(netKg * reportedPurchasePrice(record, supplierMap, reportKind))
    : Number(record.total || 0)
}
