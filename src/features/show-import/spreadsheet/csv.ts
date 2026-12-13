/**
 * Decodes a text file: UTF-8 (with or without BOM), or Windows-1250 when the bytes are not valid
 * UTF-8, which is what Excel on Central European Windows saves as "CSV".
 */
export function decodeText(data: Uint8Array): string {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(data).replace(/^﻿/, '')
  } catch {
    return new TextDecoder('windows-1250').decode(data)
  }
}

const detectDelimiter = (text: string) => {
  const firstLine = text.slice(0, text.search(/\r?\n|$/))
  const count = (character: string) => firstLine.split(character).length - 1
  return count(';') > count(',') ? ';' : ','
}

/**
 * Parses CSV text into rows of cells. Handles quoted cells with commas, quotes ("") and line
 * breaks. The delimiter is a comma or, as Excel writes it in some locales, a semicolon: whichever
 * appears more often in the first line.
 */
export function parseCsv(text: string): string[][] {
  const delimiter = detectDelimiter(text)
  const rows: string[][] = []
  let row: string[] = []
  let cell = ''
  let quoted = false

  const endCell = () => {
    row.push(cell)
    cell = ''
  }
  const endRow = () => {
    endCell()
    rows.push(row)
    row = []
  }

  for (let index = 0; index < text.length; index++) {
    const char = text[index]
    const next = text[index + 1]
    if (quoted && char === '"' && next === '"') {
      cell += '"'
      index++
    } else if (char === '"') {
      quoted = !quoted
    } else if (quoted) {
      cell += char
    } else if (char === delimiter) {
      endCell()
    } else if (char === '\n' || char === '\r') {
      if (char === '\r' && next === '\n') index++
      endRow()
    } else {
      cell += char
    }
  }
  if (cell !== '' || row.length > 0) endRow()
  return rows
}
