import { showClasses } from '@/collections/cats'

import {
  dataColumnForHeader,
  isJudgeCode,
  isTicked,
  requiredColumns,
  wcfGroupForHeader,
  type DataColumn,
} from './columns'
import type { ShowImportCat, ShowImportData, ShowImportIssue } from '../types'

export type SheetTable = {
  headers: string[]
  rows: { row: number; cells: string[] }[]
}

const columnLabels: Record<DataColumn, string> = {
  catalogNumber: 'No',
  breed: 'Breed',
  color: 'Colour',
  sex: 'Sex',
  showClass: 'Show Class',
  category: 'Kategória',
  wcfGroup: 'WCF Skupina',
  name: 'Name',
  birthday: 'Birthday',
  wcfId: 'WCF ID',
}

const parsePositiveInteger = (value: string) => {
  const trimmed = value.trim()
  if (!/^\d+(\.0+)?$/.test(trimmed)) return undefined
  const number = Number(trimmed)
  return Number.isInteger(number) && number >= 1 ? number : undefined
}

/** Accepts YYYY-MM-DD, DD-MM-YYYY and DD.MM.YYYY. Returns YYYY-MM-DD. */
const parseDate = (value: string) => {
  const trimmed = value.trim()
  const iso = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(trimmed)
  const european = /^(\d{1,2})[-./](\d{1,2})[-./](\d{4})$/.exec(trimmed)
  const parts = iso?.slice(1) ?? european?.slice(1).reverse()
  if (!parts) return undefined

  const [year, month, day] = parts
  const date = `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`
  const parsed = new Date(`${date}T00:00:00Z`)
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().startsWith(date) ? date : undefined
}

function indexColumns(headers: string[], errors: ShowImportIssue[]) {
  const dataIndex = new Map<DataColumn, number>()
  const groupIndex = new Map<number, string>()
  const otherIndexes: number[] = []

  headers.forEach((header, index) => {
    if (!header.trim()) return
    const column = dataColumnForHeader(header)
    const group = wcfGroupForHeader(header)
    if (column) {
      if (dataIndex.has(column)) {
        errors.push({ message: `Column "${header}" appears more than once.` })
      } else {
        dataIndex.set(column, index)
      }
    } else if (group) {
      groupIndex.set(index, group)
    } else {
      otherIndexes.push(index)
    }
  })

  for (const column of requiredColumns) {
    if (!dataIndex.has(column)) {
      errors.push({ message: `Required column "${columnLabels[column]}" is missing.` })
    }
  }
  if (!dataIndex.has('wcfGroup') && groupIndex.size === 0) {
    errors.push({ message: 'Column "WCF Skupina" or the WCF group tick columns are missing.' })
  }

  return { dataIndex, groupIndex, otherIndexes }
}

function readSessions(
  headers: string[],
  dataRows: SheetTable['rows'],
  otherIndexes: number[],
  errors: ShowImportIssue[],
  warnings: ShowImportIssue[],
) {
  // Any other column whose values all look like judge codes is a judging session.
  const sessionIndexes = otherIndexes.filter((index) => {
    const values = dataRows.map(({ cells }) => (cells[index] ?? '').trim()).filter(Boolean)
    return values.length > 0 && values.every(isJudgeCode)
  })
  for (const index of otherIndexes) {
    if (!sessionIndexes.includes(index)) {
      warnings.push({ message: `Column "${headers[index]}" is not recognized and was ignored.` })
    }
  }
  if (sessionIndexes.length === 0) {
    errors.push({ message: 'No session columns with judge codes (e.g. "Sobota 1") were found.' })
  }

  const sessions = sessionIndexes.map((index) => headers[index].trim())
  if (new Set(sessions).size !== sessions.length) {
    errors.push({ message: 'Two session columns have the same header.' })
  }

  return { sessions, sessionIndexes }
}

function resolveWcfGroup(
  groupColumn: string,
  tickedGroups: [number, string][],
  rowErrors: string[],
  warnings: ShowImportIssue[],
  row: number,
) {
  if (tickedGroups.length > 1) {
    rowErrors.push(
      `More than one WCF group is ticked: ${tickedGroups.map(([, g]) => g).join(', ')}.`,
    )
  } else if (!groupColumn && tickedGroups.length === 1) {
    return tickedGroups[0][1]
  } else if (!groupColumn) {
    rowErrors.push('WCF group is empty.')
  } else if (tickedGroups.length === 1 && tickedGroups[0][1] !== groupColumn) {
    warnings.push({
      row,
      message: `"WCF Skupina" is "${groupColumn}" but "${tickedGroups[0][1]}" is ticked; using "${groupColumn}".`,
    })
  }
  return groupColumn
}

function readBirthday(input: string, row: number, warnings: ShowImportIssue[]) {
  if (!input) return undefined
  const birthday = parseDate(input)
  if (!birthday) {
    warnings.push({
      row,
      message: `Birthday "${input}" is not a date and was ignored.`,
    })
  }
  return birthday
}

function mapCatRow(
  { row, cells }: SheetTable['rows'][number],
  {
    dataIndex,
    groupIndex,
    sessionIndexes,
    sessions,
  }: {
    dataIndex: Map<DataColumn, number>
    groupIndex: Map<number, string>
    sessionIndexes: number[]
    sessions: string[]
  },
  rowsByCatalogNumber: Map<number, number>,
  judgeCodes: Set<string>,
  { errors, warnings }: Pick<ShowImportData, 'errors' | 'warnings'>,
): ShowImportCat | undefined {
  const value = (column: DataColumn) => {
    const index = dataIndex.get(column)
    return index === undefined ? '' : (cells[index] ?? '').trim()
  }
  const rowErrors: string[] = []

  const catalogNumber = parsePositiveInteger(value('catalogNumber'))
  if (catalogNumber === undefined) {
    rowErrors.push(`"No" must be a positive whole number, got "${value('catalogNumber')}".`)
  } else if (rowsByCatalogNumber.has(catalogNumber)) {
    rowErrors.push(
      `Catalog number ${catalogNumber} is already used in row ${rowsByCatalogNumber.get(catalogNumber)}.`,
    )
  } else {
    rowsByCatalogNumber.set(catalogNumber, row)
  }

  for (const column of ['breed', 'color', 'sex'] as const) {
    if (!value(column)) rowErrors.push(`"${columnLabels[column]}" is empty.`)
  }

  const showClassInput = value('showClass')
  const showClass = showClasses.find((option) => option === showClassInput)
  if (!showClass) {
    rowErrors.push(
      showClassInput ? `Unknown show class "${showClassInput}".` : '"Show Class" is empty.',
    )
  }

  const category = parsePositiveInteger(value('category'))
  if (category === undefined) {
    rowErrors.push(`"Kategória" must be a positive whole number, got "${value('category')}".`)
  }

  const tickedGroups = [...groupIndex].filter(([index]) => isTicked(cells[index] ?? ''))
  const groupColumn = value('wcfGroup')
  const wcfGroup = resolveWcfGroup(groupColumn, tickedGroups, rowErrors, warnings, row)

  const judges: Record<string, string> = {}
  sessionIndexes.forEach((index, sessionPosition) => {
    const code = (cells[index] ?? '').trim().toUpperCase()
    if (!code) return
    judges[sessions[sessionPosition]] = code
    judgeCodes.add(code)
  })
  if (Object.keys(judges).length === 0) {
    warnings.push({ row, message: 'The cat is not assigned to any judge.' })
  }

  const birthday = readBirthday(value('birthday'), row, warnings)

  if (rowErrors.length > 0 || catalogNumber === undefined || category === undefined || !showClass) {
    errors.push(...rowErrors.map((message) => ({ row, message })))
    return undefined
  }

  return {
    row,
    catalogNumber,
    breed: value('breed'),
    color: value('color'),
    sex: value('sex'),
    showClass,
    wcfGroup,
    category,
    name: value('name') || undefined,
    birthday,
    wcfId: value('wcfId') || undefined,
    judges,
  }
}

export function mapRows({ headers, rows }: SheetTable): ShowImportData {
  const errors: ShowImportIssue[] = []
  const warnings: ShowImportIssue[] = []

  const { dataIndex, groupIndex, otherIndexes } = indexColumns(headers, errors)
  const dataRows = rows.filter(({ cells }) => cells.some((cell) => cell.trim() !== ''))
  const { sessionIndexes, sessions } = readSessions(
    headers,
    dataRows,
    otherIndexes,
    errors,
    warnings,
  )

  if (errors.length > 0) {
    return { cats: [], sessions, judgeCodes: [], errors, warnings }
  }

  const cats: ShowImportCat[] = []
  const judgeCodes = new Set<string>()
  const rowsByCatalogNumber = new Map<number, number>()

  const columns = { dataIndex, groupIndex, sessionIndexes, sessions }
  const issues = { errors, warnings }

  for (const row of dataRows) {
    const cat = mapCatRow(row, columns, rowsByCatalogNumber, judgeCodes, issues)
    if (cat) cats.push(cat)
  }

  if (dataRows.length === 0) {
    errors.push({ message: 'The spreadsheet contains no cats.' })
  }

  return {
    cats,
    sessions,
    judgeCodes: [...judgeCodes].sort(),
    errors,
    warnings,
  }
}
