import React, { useState } from 'react'
import { Check, Plus, Trash2 } from 'lucide-react'
import { useData } from '../../context/DataContext'
import { formatRupiah } from '../../lib/dateUtils'
import { reportedPurchaseTotal } from '../../lib/purchaseCalculations'

const parseTariff = (value) => value === '' ? null : Number(String(value).replaceAll('.', '').replace(',', '.'))

export default function Suppliers() {
  const { suppliers, addSupplier, removeSupplier, updateSupplierTariff, transactions } = useData()
  const [form, setForm] = useState({ name: '', contact: '', kebun: '', priceAdjustmentPerKg: '' })
  const [tariffs, setTariffs] = useState({})

  function handleAdd(event) {
    event.preventDefault()
    if (!form.name.trim()) return
    const priceAdjustmentPerKg = parseTariff(form.priceAdjustmentPerKg)
    if (priceAdjustmentPerKg !== null && (!Number.isFinite(priceAdjustmentPerKg) || priceAdjustmentPerKg < 0)) return
    addSupplier({ ...form, priceAdjustmentPerKg })
    setForm({ name: '', contact: '', kebun: '', priceAdjustmentPerKg: '' })
  }

  function totalFor(supplierId) {
    const supplierMap = Object.fromEntries(suppliers.map((supplier) => [supplier.id, supplier]))
    return transactions.filter((transaction) => transaction.supplierId === supplierId).reduce((sum, transaction) => sum + reportedPurchaseTotal(transaction, supplierMap, transaction.kind || 'buah'), 0)
  }

  function saveTariff(supplier) {
    const raw = Object.hasOwn(tariffs, supplier.id) ? tariffs[supplier.id] : supplier.priceAdjustmentPerKg
    const value = parseTariff(String(raw ?? ''))
    const result = updateSupplierTariff(supplier.id, value)
    if (result.ok) setTariffs((previous) => { const next = { ...previous }; delete next[supplier.id]; return next })
  }

  return <div className="mx-auto max-w-5xl px-4 py-6 md:px-8 md:py-10">
    <h1 className="mb-1 font-display text-2xl">Pemasok</h1>
    <p className="mb-6 text-sm text-ink-500">Kelola nama penjual dan tambahan tarif per kilogram untuk pembelian brondolan.</p>

    <form onSubmit={handleAdd} className="card mb-6 grid items-end gap-3 p-5 sm:grid-cols-6">
      <Field label="Nama penjual"><input className="input" value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} placeholder="Contoh: Pak Andi" required /></Field>
      <Field label="Blok / kebun"><input className="input" value={form.kebun} onChange={(event) => setForm({ ...form, kebun: event.target.value })} placeholder="Blok Utara" /></Field>
      <Field label="Kontak"><input className="input" value={form.contact} onChange={(event) => setForm({ ...form, contact: event.target.value })} placeholder="0812..." /></Field>
      <Field label="Tambahan tarif (Rp/kg)"><input className="input" inputMode="numeric" value={form.priceAdjustmentPerKg} onChange={(event) => setForm({ ...form, priceAdjustmentPerKg: event.target.value.replace(/[^0-9.,]/g, '') })} placeholder="Kosong = tidak dicatat" /></Field>
      <button type="submit" className="btn-primary sm:col-span-2"><Plus size={16} /> Tambah penjual</button>
    </form>

    <div className="card table-scroll overflow-hidden">
      <table className="w-full">
        <thead><tr><th className="table-head">Nama</th><th className="table-head">Blok / kebun</th><th className="table-head">Kontak</th><th className="table-head">Tambahan tarif brondolan</th><th className="table-head">Total transaksi</th><th className="table-head"><span className="sr-only">Aksi</span></th></tr></thead>
        <tbody>{suppliers.map((supplier) => <tr key={supplier.id}>
          <td className="table-cell font-medium">{supplier.name}</td>
          <td className="table-cell">{supplier.kebun || '—'}</td>
          <td className="table-cell">{supplier.contact || '—'}</td>
          <td className="table-cell"><div className="flex min-w-44 items-center gap-2"><input aria-label={`Tambahan tarif ${supplier.name}`} className="input !w-32 !py-2" inputMode="numeric" value={Object.hasOwn(tariffs, supplier.id) ? tariffs[supplier.id] : supplier.priceAdjustmentPerKg ?? ''} onChange={(event) => setTariffs((previous) => ({ ...previous, [supplier.id]: event.target.value.replace(/[^0-9.,]/g, '') }))} placeholder="Tidak dicatat" /><button type="button" className="btn-ghost !px-2 !py-2" onClick={() => saveTariff(supplier)} title="Simpan tarif" aria-label={`Simpan tarif ${supplier.name}`}><Check size={15} /></button></div></td>
          <td className="table-cell">{formatRupiah(totalFor(supplier.id))}</td>
          <td className="table-cell"><button type="button" onClick={() => removeSupplier(supplier.id)} className="text-ink-500 hover:text-red-700" aria-label={`Hapus ${supplier.name}`}><Trash2 size={15} /></button></td>
        </tr>)}</tbody>
      </table>
    </div>
  </div>
}

function Field({ label, children }) { return <div><label className="label">{label}</label>{children}</div> }
