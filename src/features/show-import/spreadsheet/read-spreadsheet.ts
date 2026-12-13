import { Readable } from 'node:stream'

import ExcelJS from 'exceljs'

import { isHeaderRow, isJudgesHeaderRow, normalizeHeader } from './columns'
import type { SheetTable } from './map-rows'

/** The sheet with all cats; the other sheets of the current file are summaries. */
const preferredSheetNames = ['kompletny zoznam']

/** Header row is searched for in the first rows of a sheet. */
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

export type Sheet = {
  name: string
  /** Only rows that contain something, with their spreadsheet row numbers. */
  rows: { row: number; cells: string[] }[]
}

const rowCells = (row: ExcelJS.Row) => {
  const cells: string[] = []
  row.eachCell({ includeEmpty: true }, (cell, column) => {
    cells[column - 1] = cellToString(cell.value)
  })
  return Array.from(cells, (cell) => cell ?? '')
}

const bytes = (data: ArrayBuffer | Uint8Array) =>
  data instanceof ArrayBuffer ? data : Uint8Array.from(data).buffer

/** The regular reader: loads the whole workbook. */
async function loadSheets(data: ArrayBuffer | Uint8Array): Promise<Sheet[]> {
  const workbook = new ExcelJS.Workbook()
  await workbook.xlsx.load(bytes(data))
  return workbook.worksheets.map((worksheet) => {
    const rows: Sheet['rows'] = []
    worksheet.eachRow({ includeEmpty: false }, (row, number) => {
      rows.push({ row: number, cells: rowCells(row) })
    })
    return { name: worksheet.name, rows }
  })
}

/** The streaming reader: skips drawings and charts. */
async function streamSheets(data: ArrayBuffer | Uint8Array): Promise<Sheet[]> {
  const reader = new ExcelJS.stream.xlsx.WorkbookReader(Readable.from([Buffer.from(bytes(data))]), {
    entries: 'emit',
    sharedStrings: 'cache',
    styles: 'cache',
    hyperlinks: 'ignore',
    worksheets: 'emit',
  })

  const sheets: Sheet[] = []
  for await (const worksheet of reader) {
    const rows: Sheet['rows'] = []
    for await (const row of worksheet) {
      rows.push({ row: row.number, cells: rowCells(row) })
    }
    // The sheet name is unknown when the workbook part comes after the sheets in the file.
    sheets.push({ name: (worksheet as unknown as { name?: string }).name ?? '', rows })
  }
  return sheets
}

/**
 * Reads every sheet as text cells. The regular reader crashes on charts written by some
 * generators (e.g. Python's openpyxl), and the organizer's file is script-generated, so such files
 * are read again with the streaming reader, which skips drawings and charts.
 */
export async function readSheets(data: ArrayBuffer | Uint8Array): Promise<Sheet[]> {
  try {
    return await loadSheets(data)
  } catch {
    return streamSheets(data)
  }
}

export const findHeaderRow = (sheet: Sheet, isHeader: (cells: string[]) => boolean) =>
  sheet.rows.find(({ row, cells }) => row <= headerSearchRows && isHeader(cells))

export const readTable = (sheet: Sheet, header: Sheet['rows'][number]): SheetTable => {
  const columnCount = Math.max(...sheet.rows.map(({ cells }) => cells.length))
  const pad = (cells: string[]) =>
    Array.from({ length: columnCount }, (_, index) => cells[index] ?? '')
  return {
    headers: pad(header.cells),
    rows: sheet.rows
      .filter(({ row }) => row > header.row)
      .map(({ row, cells }) => ({ row, cells: pad(cells) })),
  }
}

export class SpreadsheetError extends Error {}

export type ShowWorkbook = {
  /** The cat list. */
  cats: SheetTable
  /** The optional judges sheet: code, name, email, phone. */
  judges?: SheetTable
}

/** Reads the cat list sheet and the optional judges sheet of an .xlsx file as text cells. */
export async function readSpreadsheet(data: ArrayBuffer | Uint8Array): Promise<ShowWorkbook> {
  let worksheets: Sheet[]
  try {
    worksheets = await readSheets(data)
  } catch {
    throw new SpreadsheetError('The file is not a valid .xlsx spreadsheet.')
  }

  const sheets = [
    ...worksheets.filter((sheet) => preferredSheetNames.includes(normalizeHeader(sheet.name))),
    ...worksheets,
  ]

  let cats: SheetTable | undefined
  let catSheet: Sheet | undefined
  for (const sheet of sheets) {
    const header = findHeaderRow(sheet, isHeaderRow)
    if (!header) continue
    cats = readTable(sheet, header)
    catSheet = sheet
    break
  }
  if (!cats) {
    throw new SpreadsheetError('No sheet with a header row containing "No" and "Breed" was found.')
  }

  let judges: SheetTable | undefined
  for (const sheet of worksheets) {
    if (sheet === catSheet) continue
    const header = findHeaderRow(sheet, isJudgesHeaderRow)
    if (!header) continue
    judges = readTable(sheet, header)
    break
  }

  return { cats, judges }
}
