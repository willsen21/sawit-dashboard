import { STONE_TYPES, canonicalStoneType } from './stoneUtils'

export const STONE_SPLIT_PURCHASE_PER_KG = 164.5
export const STONE_SPLIT_TRUCK_PER_KG = 140
export const STONE_BESSCOSS_TRUCK_COST = 4_800_000
export const STONE_EXTRA_TRUCK_COST = 500_000

export function calculateStoneSaleEconomics({ type, netKg, pricePerKg, truckCount = 1, extraTruckCost = false }) {
  const canonicalType = canonicalStoneType(type)
  const quantity = Number(netKg) || 0
  const price = Number(pricePerKg) || 0
  const vehicles = Math.max(1, Number.parseInt(truckCount, 10) || 1)
  const extraCost = extraTruckCost ? STONE_EXTRA_TRUCK_COST * vehicles : 0
  let capitalCost = null

  if (canonicalType === STONE_TYPES[0]) {
    capitalCost = STONE_BESSCOSS_TRUCK_COST * vehicles + extraCost
  } else if (canonicalType.startsWith('Batu Split')) {
    capitalCost = Math.round(quantity * (STONE_SPLIT_PURCHASE_PER_KG + STONE_SPLIT_TRUCK_PER_KG) + extraCost)
  }

  const grossSale = Math.round(quantity * price)
  return {
    grossSale,
    capitalCost,
    profit: capitalCost === null ? null : grossSale - capitalCost,
    extraCost,
    truckCount: vehicles,
  }
}

export function getStoneSaleEconomics(sale) {
  if (Number.isFinite(Number(sale.capitalCost)) && sale.capitalCost != null) {
    const grossSale = Number(sale.total || Math.round((Number(sale.netKg) || 0) * (Number(sale.pricePerKg) || 0)))
    return { grossSale, capitalCost: Number(sale.capitalCost), profit: Number(sale.profit ?? grossSale - Number(sale.capitalCost)), legacy: false }
  }

  const type = canonicalStoneType(sale.type)
  const legacyProfitPerKg = type === STONE_TYPES[0] ? 110 : type.startsWith('Batu Split') ? 120 : null
  if (legacyProfitPerKg === null) return { grossSale: Number(sale.total || 0), capitalCost: null, profit: null, legacy: true }
  const grossSale = Number(sale.total || Math.round((Number(sale.netKg) || 0) * (Number(sale.pricePerKg) || 0)))
  const profit = Math.round((Number(sale.netKg) || 0) * legacyProfitPerKg)
  return { grossSale, capitalCost: grossSale - profit, profit, legacy: true }
}
