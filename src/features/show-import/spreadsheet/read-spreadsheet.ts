import ExcelJS from 'exceljs'

import { isHeaderRow, normalizeHeader } from './columns'
import type { SheetTable } from './map-rows'

const preferredSheetName = 'kompletny zoznam'
const headerSearchRows = 20

const cellToString = (value: ExcelJS.CellValue): string => {
  if (value === null || value === undefined) return ''
  if (value instanceof Date) return value.toISOString().slice(0, 10)
  if (typeof value === 'object') {
    if ('richText' in value) return value.richText.map((part) => part.text).join('')
    if ('formula' in value || 'sharedFormula' in value) return cellToString(value.result)
    if ('text' in value) return value.text
    return ''
  }
  return String(value)
}

const rowCells = (row: ExcelJS.Row, columnCount: number) =>
  Array.from({ length: columnCount }, (_, index) => cellToString(row.getCell(index + 1).value))

const findHeaderRow = (sheet: ExcelJS.Worksheet) => {
  const last = Math.min(sheet.rowCount, headerSearchRows)
  for (let number = 1; number <= last; number++) {
    if (isHeaderRow(rowCells(sheet.getRow(number), sheet.columnCount))) return number
  }
  return undefined
}

export class SpreadsheetError extends Error {}

export async function readSpreadsheet(data: ArrayBuffer | Uint8Array): Promise<SheetTable> {
  const workbook = new ExcelJS.Workbook()
  try {
    await workbook.xlsx.load(data instanceof ArrayBuffer ? data : Uint8Array.from(data).buffer)
  } catch {
    throw new SpreadsheetError('The file is not a valid .xlsx spreadsheet.')
  }

  const preferred = workbook.worksheets.find(
    (sheet) => normalizeHeader(sheet.name) === preferredSheetName,
  )
  const sheets = preferred
    ? [preferred, ...workbook.worksheets.filter((sheet) => sheet !== preferred)]
    : workbook.worksheets

  for (const sheet of sheets) {
    const headerRow = findHeaderRow(sheet)
    if (headerRow === undefined) continue

    const columnCount = sheet.columnCount
    const rows: SheetTable['rows'] = []
    for (let number = headerRow + 1; number <= sheet.rowCount; number++) {
      rows.push({ row: number, cells: rowCells(sheet.getRow(number), columnCount) })
    }
    return { headers: rowCells(sheet.getRow(headerRow), columnCount), rows }
  }

  throw new SpreadsheetError('No sheet with a header row containing "No" and "Breed" was found.')
}
