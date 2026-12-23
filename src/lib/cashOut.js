export const CASH_OUT_CATEGORIES = ['Pinjaman', 'Upah', 'Uang jalan', 'Operasional', 'Koreksi kas', 'Lainnya']

export function cashOutCategory(item) {
  return CASH_OUT_CATEGORIES.includes(item?.category) ? item.category : 'Pinjaman'
}

export function loanRepaymentTotal(item) {
  return (Array.isArray(item?.repayments) ? item.repayments : []).reduce((sum, payment) => sum + (Number(payment.amount) || 0), 0)
}

export function loanStatus(item) {
  const remaining = Math.max(0, (Number(item?.amount) || 0) - loanRepaymentTotal(item))
  return remaining <= 0 ? 'Lunas' : loanRepaymentTotal(item) > 0 ? 'Sebagian' : 'Belum lunas'
}

export function loanRemaining(item) {
  return Math.max(0, (Number(item?.amount) || 0) - loanRepaymentTotal(item))
}
