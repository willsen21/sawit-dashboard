import { STONE_TYPES, canonicalStoneType } from './stoneUtils'

export const STONE_SPLIT_PURCHASE_PER_KG = 164.5
export const STONE_SPLIT_TRUCK_PER_KG = 140
export const STONE_BESSCOSS_TRUCK_COST = 4_800_000
export const STONE_EXTRA_TRUCK_COST = 500_000

export function calculateStoneStockCost({ type, quantityKg, truckCount = 1, extraTruckCost = false }) {
  const canonicalType = canonicalStoneType(type)
  const quantity = Number(quantityKg) || 0
  const vehicles = Math.max(1, Number.parseInt(truckCount, 10) || 1)
  const extraCost = extraTruckCost ? STONE_EXTRA_TRUCK_COST * vehicles : 0
  let capitalCost = null

  if (canonicalType === STONE_TYPES[0]) {
    capitalCost = STONE_BESSCOSS_TRUCK_COST * vehicles + extraCost
  } else if (canonicalType.startsWith('Batu Split')) {
    capitalCost = Math.round(quantity * (STONE_SPLIT_PURCHASE_PER_KG + STONE_SPLIT_TRUCK_PER_KG) + extraCost)
  }

  return {
    capitalCost,
    extraCost,
    truckCount: vehicles,
  }
}

export function calculateStoneSaleEconomics({ type, netKg, pricePerKg, capitalCost = null }) {
  const quantity = Number(netKg) || 0
  const price = Number(pricePerKg) || 0
  const grossSale = Math.round(quantity * price)
  return { grossSale, capitalCost, profit: capitalCost === null ? null : grossSale - Number(capitalCost) }
}

export function calculateStoneSaleBatchCosts(stockEntries, sales, uses = []) {
  const batchesByType = new Map()
  const addBatch = (entry) => {
    const type = canonicalStoneType(entry.type)
    if (!batchesByType.has(type)) batchesByType.set(type, [])
    batchesByType.get(type).push({
      remainingKg: Number(entry.quantityKg) || 0,
      unitCost: entry.capitalCost == null ? null : Number(entry.capitalCost) / (Number(entry.quantityKg) || 1),
      stockDate: entry.date,
      extraTruckCost: Boolean(entry.extraTruckCost),
      ppUnitCost: entry.extraTruckCost
        ? STONE_EXTRA_TRUCK_COST * (Number(entry.truckCount) || 1) / (Number(entry.quantityKg) || 1)
        : 0,
    })
  }

  const events = [
    ...stockEntries.map((item) => ({ ...item, kind: 'stock' })),
    ...sales.map((item) => ({ ...item, kind: 'sale', quantity: Number(item.netKg) || 0 })),
    ...uses.map((item) => ({ ...item, kind: 'use', quantity: Number(item.quantityKg) || 0 })),
  ].sort((a, b) => {
    const chronological = byDateAndTime(a, b)
    if (chronological) return chronological
    const priority = { stock: 0, sale: 1, use: 2 }
    return priority[a.kind] - priority[b.kind]
  })
  const costs = new Map()

  for (const event of events) {
    if (event.kind === 'stock') {
      addBatch(event)
      continue
    }
    const batches = batchesByType.get(canonicalStoneType(event.type)) || []
    let remaining = event.quantity
    let cost = 0
    let ppCost = 0
    let ppAffectedKg = 0
    const ppAllocations = []
    let known = true
    for (const batch of batches) {
      if (remaining <= 0) break
      if (batch.remainingKg <= 0) continue
      const allocated = Math.min(remaining, batch.remainingKg)
      if (batch.unitCost === null) known = false
      else cost += batch.unitCost * allocated
      if (batch.extraTruckCost) {
        const allocatedPpCost = batch.ppUnitCost * allocated
        ppCost += allocatedPpCost
        ppAffectedKg += allocated
        ppAllocations.push({ date: batch.stockDate, quantityKg: allocated, ppCost: Math.round(allocatedPpCost) })
      }
      batch.remainingKg -= allocated
      remaining -= allocated
    }
    if (remaining > 0) known = false
    if (event.kind === 'sale') costs.set(event.id, {
      capitalCost: known ? Math.round(cost) : null,
      known,
      ppCost: Math.round(ppCost),
      ppAffectedKg,
      ppAllocations,
    })
  }
  return costs
}

function byDateAndTime(a, b) {
  return String(a.date || '').localeCompare(String(b.date || '')) || String(a.createdAt || '').localeCompare(String(b.createdAt || ''))
}

export function getStoneSaleEconomics(sale, batchCost = null) {
  if (Number.isFinite(Number(sale.capitalCost)) && sale.capitalCost != null) {
    const grossSale = Number(sale.total || Math.round((Number(sale.netKg) || 0) * (Number(sale.pricePerKg) || 0)))
    return { grossSale, capitalCost: Number(sale.capitalCost), profit: Number(sale.profit ?? grossSale - Number(sale.capitalCost)), legacy: false }
  }

  if (batchCost?.known && batchCost.capitalCost != null) {
    const grossSale = Number(sale.total || Math.round((Number(sale.netKg) || 0) * (Number(sale.pricePerKg) || 0)))
    return { grossSale, capitalCost: batchCost.capitalCost, profit: grossSale - batchCost.capitalCost, legacy: false }
  }

  const type = canonicalStoneType(sale.type)
  const legacyProfitPerKg = type === STONE_TYPES[0] ? 110 : type.startsWith('Batu Split') ? 120 : null
  if (legacyProfitPerKg === null) return { grossSale: Number(sale.total || 0), capitalCost: null, profit: null, legacy: true }
  const grossSale = Number(sale.total || Math.round((Number(sale.netKg) || 0) * (Number(sale.pricePerKg) || 0)))
  const profit = Math.round((Number(sale.netKg) || 0) * legacyProfitPerKg)
  return { grossSale, capitalCost: grossSale - profit, profit, legacy: true }
}
