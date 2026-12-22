export default function TablePagination({ page, pages, onChange, pageSize = 21 }) {
  if (pages <= 1) return null

  return <nav className="flex flex-wrap items-center justify-between gap-3 border-t border-ink-900/8 px-5 py-3" aria-label="Navigasi halaman tabel">
    <p className="text-xs text-ink-500">Halaman <b className="text-ink-700">{page}</b> dari {pages} · maksimal {pageSize} baris per halaman</p>
    <div className="flex items-center gap-2">
      <button type="button" className="btn-ghost !px-3 !py-2 text-xs disabled:cursor-not-allowed disabled:opacity-50" disabled={page <= 1} onClick={() => onChange(page - 1)}>Sebelumnya</button>
      <button type="button" className="btn-ghost !px-3 !py-2 text-xs disabled:cursor-not-allowed disabled:opacity-50" disabled={page >= pages} onClick={() => onChange(page + 1)}>Berikutnya</button>
    </div>
  </nav>
}
