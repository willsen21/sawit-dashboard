export const STONE_TYPES = ['Batu Besscoss', 'Batu Split 5/7', 'Batu Split 2/3', 'Batu Split 1/2', 'Pasir', 'Tanah Merah']

const LEGACY_STONE_TYPES = {
  'Batu A': STONE_TYPES[0],
  'Batu B': STONE_TYPES[1],
  'Batu C': STONE_TYPES[2],
  'Batu D': STONE_TYPES[3],
}

export function canonicalStoneType(type) {
  return LEGACY_STONE_TYPES[type] || type
}

export function formatDriverName(name) {
  return String(name || '').trim().toLocaleLowerCase('id-ID').replace(/\b\p{L}/gu, (letter) => letter.toLocaleUpperCase('id-ID'))
}

export function stonePaymentMethodLabel(row) {
  if (row?.paymentMethod === 'transfer') return 'Transfer'
  if (row?.paymentMethod === 'cash') return 'Tunai'
  if (row?.paymentMethod === 'paid') return 'Tidak dicatat'
  return 'Tidak dicatat'
}

export function stonePaymentStatus(row) {
  return row?.paymentStatus === 'paid' || row?.paymentMethod === 'paid' ? 'paid' : 'pending'
}
