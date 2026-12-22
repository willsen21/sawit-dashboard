const encoder = new TextEncoder()

function xmlEscape(value) {
  return String(value ?? '').replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&apos;')
}

function columnName(index) {
  let name = ''
  for (let value = index + 1; value > 0; value = Math.floor((value - 1) / 26)) name = String.fromCharCode(65 + ((value - 1) % 26)) + name
  return name
}

function crc32(bytes) {
  let crc = 0xffffffff
  for (const byte of bytes) {
    crc ^= byte
    for (let bit = 0; bit < 8; bit += 1) crc = (crc >>> 1) ^ ((crc & 1) ? 0xedb88320 : 0)
  }
  return (crc ^ 0xffffffff) >>> 0
}

function put16(view, offset, value) { view.setUint16(offset, value, true) }
function put32(view, offset, value) { view.setUint32(offset, value >>> 0, true) }

function zipStored(files) {
  const localParts = []
  const centralParts = []
  let localOffset = 0

  for (const file of files) {
    const name = encoder.encode(file.name)
    const content = encoder.encode(file.content)
    const checksum = crc32(content)
    const local = new Uint8Array(30 + name.length + content.length)
    const localView = new DataView(local.buffer)
    put32(localView, 0, 0x04034b50); put16(localView, 4, 20); put16(localView, 6, 0); put16(localView, 8, 0)
    put16(localView, 10, 0); put16(localView, 12, 0); put32(localView, 14, checksum)
    put32(localView, 18, content.length); put32(localView, 22, content.length); put16(localView, 26, name.length); put16(localView, 28, 0)
    local.set(name, 30); local.set(content, 30 + name.length)
    localParts.push(local)

    const central = new Uint8Array(46 + name.length)
    const centralView = new DataView(central.buffer)
    put32(centralView, 0, 0x02014b50); put16(centralView, 4, 20); put16(centralView, 6, 20); put16(centralView, 8, 0); put16(centralView, 10, 0)
    put16(centralView, 12, 0); put16(centralView, 14, 0); put32(centralView, 16, checksum)
    put32(centralView, 20, content.length); put32(centralView, 24, content.length); put16(centralView, 28, name.length)
    put16(centralView, 30, 0); put16(centralView, 32, 0); put16(centralView, 34, 0); put16(centralView, 36, 0); put32(centralView, 38, 0); put32(centralView, 42, localOffset)
    central.set(name, 46); centralParts.push(central)
    localOffset += local.length
  }

  const centralSize = centralParts.reduce((sum, part) => sum + part.length, 0)
  const end = new Uint8Array(22)
  const endView = new DataView(end.buffer)
  put32(endView, 0, 0x06054b50); put16(endView, 4, 0); put16(endView, 6, 0)
  put16(endView, 8, files.length); put16(endView, 10, files.length); put32(endView, 12, centralSize); put32(endView, 16, localOffset); put16(endView, 20, 0)
  const result = new Uint8Array(localOffset + centralSize + end.length)
  let offset = 0
  for (const part of [...localParts, ...centralParts, end]) { result.set(part, offset); offset += part.length }
  return result
}

export function buildXlsx(rows, columns, sheetName = 'Riwayat') {
  const sheetRows = [columns.map((column) => column.label), ...rows.map((row) => columns.map((column) => row[column.key]))]
  const xmlRows = sheetRows.map((row, rowIndex) => {
    const cells = row.map((value, columnIndex) => {
      const ref = `${columnName(columnIndex)}${rowIndex + 1}`
      if (typeof value === 'number' && Number.isFinite(value)) return `<c r="${ref}"><v>${value}</v></c>`
      return `<c r="${ref}" t="inlineStr"><is><t xml:space="preserve">${xmlEscape(value)}</t></is></c>`
    }).join('')
    return `<row r="${rowIndex + 1}">${cells}</row>`
  }).join('')
  const sheet = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><dimension ref="A1:${columnName(columns.length - 1)}${sheetRows.length}"/><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><sheetFormatPr defaultRowHeight="15"/><sheetData>${xmlRows}</sheetData><autoFilter ref="A1:${columnName(columns.length - 1)}${sheetRows.length}"/></worksheet>`
  const workbook = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="${xmlEscape(sheetName.slice(0, 31))}" sheetId="1" r:id="rId1"/></sheets></workbook>`
  const files = [
    { name: '[Content_Types].xml', content: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>' },
    { name: '_rels/.rels', content: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>' },
    { name: 'xl/workbook.xml', content: workbook },
    { name: 'xl/_rels/workbook.xml.rels', content: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>' },
    { name: 'xl/worksheets/sheet1.xml', content: sheet },
  ]
  return zipStored(files)
}

export function downloadXlsx(rows, columns, filename, sheetName = 'Riwayat') {
  const blob = new Blob([buildXlsx(rows, columns, sheetName)], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = filename
  anchor.click()
  URL.revokeObjectURL(url)
}
