import { STONE_TYPES, canonicalStoneType } from './stoneUtils'

export const STONE_SPLIT_PURCHASE_PER_KG = 164.5
export const STONE_SPLIT_TRUCK_PER_KG = 140
export const STONE_BESSCOSS_TRUCK_COST = 4_800_000
export const STONE_EXTRA_TRUCK_COST = 500_000
export const STONE_PP_COST_PER_KG = 15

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

export function calculateStoneSaleBatchCosts(stockEntries, sales, uses = []) {
  const batchesByType = new Map()
  const addBatch = (entry) => {
    const type = canonicalStoneType(entry.type)
    if (!batchesByType.has(type)) batchesByType.set(type, [])
    batchesByType.get(type).push({
      remainingKg: Number(entry.quantityKg) || 0,
      stockDate: entry.date,
      extraTruckCost: Boolean(entry.extraTruckCost),
      ppKnown: Boolean(entry.costDetailsEntered),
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
    let ppAffectedKg = 0
    let ppKnown = true
    const ppAllocations = []
    for (const batch of batches) {
      if (remaining <= 0) break
      if (batch.remainingKg <= 0) continue
      const allocated = Math.min(remaining, batch.remainingKg)
      if (!batch.ppKnown) ppKnown = false
      if (batch.extraTruckCost) {
        ppAffectedKg += allocated
        ppAllocations.push({ date: batch.stockDate, quantityKg: allocated })
      }
      batch.remainingKg -= allocated
      remaining -= allocated
    }
    if (remaining > 0) {
      ppKnown = false
    }
    if (event.kind === 'sale') costs.set(event.id, {
      ppKnown,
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
  const type = canonicalStoneType(sale.type)
  const netKg = Number(sale.netKg) || 0
  const pricePerKg = Number(sale.pricePerKg) || 0
  const grossSale = Number(sale.total || Math.round((Number(sale.netKg) || 0) * (Number(sale.pricePerKg) || 0)))
  const ppAffectedKg = sale.extraTruckCost && sale.costMethod !== 'stock'
    ? netKg
    : Math.min(netKg, Number(batchCost?.ppAffectedKg) || 0)
  const legacy = !batchCost?.ppKnown && !sale.extraTruckCost

  if (type === STONE_TYPES[0]) {
    const profit = Math.round(netKg * 110 - ppAffectedKg * STONE_PP_COST_PER_KG)
    return { grossSale, capitalCost: grossSale - profit, profit, legacy }
  }
  if (type.startsWith('Batu Split')) {
    const capitalCost = Math.round(netKg * (STONE_SPLIT_PURCHASE_PER_KG + STONE_SPLIT_TRUCK_PER_KG) + ppAffectedKg * STONE_PP_COST_PER_KG)
    return { grossSale, capitalCost, profit: grossSale - capitalCost, legacy }
  }
  if (Number.isFinite(Number(sale.capitalCost)) && sale.capitalCost != null) {
    const capitalCost = Number(sale.capitalCost)
    return { grossSale, capitalCost, profit: Number(sale.profit ?? grossSale - capitalCost), legacy: true }
  }
  return { grossSale, capitalCost: null, profit: null, legacy: true }
}
