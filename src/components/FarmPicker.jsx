import React, { useMemo, useState } from 'react'

export default function FarmPicker({ farms = [], value, onChange, required = false, emptyLabel = 'Pilih lahan', className = 'input' }) {
  const options = useMemo(() => [...farms].sort((a, b) => `${a.name || ''} ${a.location || ''}`.localeCompare(`${b.name || ''} ${b.location || ''}`, 'id')), [farms])
  const selected = options.find((farm) => farm.id === value)
  const [query, setQuery] = useState('')
  const shown = query ? options.filter((farm) => `${farm.name || ''} ${farm.location || ''}`.toLocaleLowerCase('id-ID').includes(query.toLocaleLowerCase('id-ID'))) : options
  return <div>
    <input className={className} list={`farm-options-${value || 'all'}`} value={query || (selected ? `${selected.name} - ${selected.location || 'Lokasi belum diisi'}` : '')} onChange={(event) => {
      const next = event.target.value
      setQuery(next)
      const match = options.find((farm) => `${farm.name} - ${farm.location || 'Lokasi belum diisi'}` === next)
      if (match) onChange(match.id)
      else if (!next) onChange('')
    }} onBlur={() => { if (selected) setQuery('') }} placeholder={emptyLabel} required={required} />
    <datalist id={`farm-options-${value || 'all'}`}>{shown.map((farm) => <option key={farm.id} value={`${farm.name} - ${farm.location || 'Lokasi belum diisi'}`} />)}</datalist>
  </div>
}
