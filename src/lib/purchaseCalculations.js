export function calculateBrondolanNetKg(grossKg, deductionPercent) {
  const gross = Number(grossKg) || 0
  const percent = Number(deductionPercent) || 0
  return Math.max(0, gross - Math.round(gross * percent / 100))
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
