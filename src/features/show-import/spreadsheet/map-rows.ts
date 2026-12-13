import { showClasses } from '@/collections/cats'

import {
  dataColumnForHeader,
  isEmail,
  isJudgeCode,
  isJudgeValue,
  isTicked,
  judgeColumnForHeader,
  judgeKey,
  judgeLabel,
  requiredColumns,
  wcfGroupForHeader,
  type DataColumn,
  type JudgeColumn,
} from './columns'
import { sessionWeekday } from './session-dates'
import type {
  ShowImportCat,
  ShowImportContact,
  ShowImportData,
  ShowImportIssue,
  ShowImportJudge,
} from '../types'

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
  ownerEmail: 'Owner email',
  ownerName: 'Owner',
  ownerPhone: 'Owner phone',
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

/**
 * A judging session is any other column whose values all look like judge codes (A, B, …), or a
 * column named after a day or a session ("Sobota 1", "Session 2") holding judges' names.
 */
function isSessionColumn(header: string, values: string[]) {
  if (values.length === 0) return false
  if (values.every(isJudgeCode)) return true
  const sessionHeader =
    sessionWeekday(header) !== undefined || /^(session|posudzovanie)\b/i.test(header.trim())
  return sessionHeader && values.every(isJudgeValue)
}

function readSessions(
  headers: string[],
  dataRows: SheetTable['rows'],
  otherIndexes: number[],
  errors: ShowImportIssue[],
  warnings: ShowImportIssue[],
) {
  const sessionIndexes = otherIndexes.filter((index) =>
    isSessionColumn(
      headers[index],
      dataRows.map(({ cells }) => (cells[index] ?? '').trim()).filter(Boolean),
    ),
  )
  for (const index of otherIndexes) {
    if (!sessionIndexes.includes(index)) {
      warnings.push({ message: `Column "${headers[index]}" is not recognized and was ignored.` })
    }
  }
  if (sessionIndexes.length === 0) {
    errors.push({
      message: 'No session columns with judges (e.g. "Sobota 1" with A, B, … or names) were found.',
    })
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

/** The owner of a cat row; linked only when the row has an owner email. */
function readOwner(
  value: (column: DataColumn) => string,
  row: number,
  rowErrors: string[],
  warnings: ShowImportIssue[],
): ShowImportContact | undefined {
  const email = value('ownerEmail').toLowerCase()
  if (email && !isEmail(email)) {
    rowErrors.push(`Owner email "${value('ownerEmail')}" is not a valid email address.`)
    return undefined
  }
  if (email) {
    return { email, name: value('ownerName') || undefined, phone: value('ownerPhone') || undefined }
  }
  if (value('ownerName') || value('ownerPhone')) {
    warnings.push({
      row,
      message: 'The owner has no email, so the cat was not linked to an owner.',
    })
  }
  return undefined
}

/**
 * The judge of each session. The same judge written slightly differently ("Gruhn Michael " vs
 * "gruhn michael") is one judge, shown as first written.
 */
function readJudges(
  cells: string[],
  sessionIndexes: number[],
  sessions: string[],
  judgeLabels: Map<string, string>,
) {
  const judges: Record<string, string> = {}
  sessionIndexes.forEach((index, sessionPosition) => {
    const written = (cells[index] ?? '').trim()
    if (!written) return
    const key = judgeKey(written)
    if (!judgeLabels.has(key)) judgeLabels.set(key, judgeLabel(written))
    judges[sessions[sessionPosition]] = judgeLabels.get(key)!
  })
  return judges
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
  judgeLabels: Map<string, string>,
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

  const owner = readOwner(value, row, rowErrors, warnings)

  const category = parsePositiveInteger(value('category'))
  if (category === undefined) {
    rowErrors.push(`"Kategória" must be a positive whole number, got "${value('category')}".`)
  }

  const tickedGroups = [...groupIndex].filter(([index]) => isTicked(cells[index] ?? ''))
  const groupColumn = value('wcfGroup')
  const wcfGroup = resolveWcfGroup(groupColumn, tickedGroups, rowErrors, warnings, row)

  const judges = readJudges(cells, sessionIndexes, sessions, judgeLabels)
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
    owner,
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
    return { cats: [], sessions, judgeCodes: [], judgeContacts: {}, errors, warnings }
  }

  const cats: ShowImportCat[] = []
  const judgeLabels = new Map<string, string>()
  const rowsByCatalogNumber = new Map<number, number>()

  const columns = { dataIndex, groupIndex, sessionIndexes, sessions }
  const issues = { errors, warnings }

  for (const row of dataRows) {
    const cat = mapCatRow(row, columns, rowsByCatalogNumber, judgeLabels, issues)
    if (cat) cats.push(cat)
  }

  if (dataRows.length === 0) {
    errors.push({ message: 'The spreadsheet contains no cats.' })
  }

  return {
    cats,
    sessions,
    judgeCodes: [...new Set(cats.flatMap((cat) => Object.values(cat.judges)))].sort(),
    judgeContacts: {},
    errors,
    warnings,
  }
}

/** The judge's steward from the judges sheet, when the sheet has steward columns. */
function readSteward(
  value: (column: JudgeColumn) => string,
  code: string,
  row: number,
  issue: (message: string) => void,
  warnings: ShowImportIssue[],
): ShowImportContact | undefined {
  const email = value('stewardEmail').toLowerCase()
  if (email && !isEmail(email)) {
    issue(`steward email "${value('stewardEmail')}" of judge ${code} is not a valid email address.`)
    return undefined
  }
  if (email) {
    return {
      email,
      name: value('stewardName') || undefined,
      phone: value('stewardPhone') || undefined,
    }
  }
  if (value('stewardName') || value('stewardPhone')) {
    warnings.push({
      row,
      message: `Judges sheet: the steward of judge ${code} has no email; choose the steward by hand.`,
    })
  }
  return undefined
}

function reportUnmatchedJudges(
  judgeCodes: string[],
  judgeContacts: Record<string, ShowImportJudge>,
  warnings: ShowImportIssue[],
) {
  for (const code of judgeCodes) {
    if (!judgeContacts[code]) {
      warnings.push({
        message: `Judge ${code} is not in the judges sheet; choose the judge by hand.`,
      })
    }
  }
  const usedCodes = new Set(judgeCodes)
  for (const code of Object.keys(judgeContacts)) {
    if (!usedCodes.has(code)) {
      warnings.push({ message: `Judge ${code} from the judges sheet has no cats assigned.` })
    }
  }
}

/**
 * Maps the optional judges sheet (code or name, email, phone, steward) and adds its problems to
 * `data`. A judge in the sheet is matched to the cat list by code or name, however it is written.
 */
export function addJudges(data: ShowImportData, { headers, rows }: SheetTable): ShowImportData {
  const errors: ShowImportIssue[] = [...data.errors]
  const warnings: ShowImportIssue[] = [...data.warnings]
  const judgeContacts: Record<string, ShowImportJudge> = {}
  const sessionJudges = new Map(data.judgeCodes.map((code) => [judgeKey(code), code]))

  const index = new Map<JudgeColumn, number>()
  headers.forEach((header, position) => {
    const column = judgeColumnForHeader(header)
    if (column && !index.has(column)) index.set(column, position)
  })

  for (const { row, cells } of rows) {
    if (cells.every((cell) => cell.trim() === '')) continue
    const value = (column: JudgeColumn) => {
      const position = index.get(column)
      return position === undefined ? '' : (cells[position] ?? '').trim()
    }
    const issue = (message: string) => errors.push({ row, message: `Judges sheet: ${message}` })
    const code = sessionJudges.get(judgeKey(value('code'))) ?? judgeLabel(value('code'))
    const email = value('email').toLowerCase()

    if (!isJudgeValue(value('code'))) {
      issue(`judge "${value('code')}" must be a code (1–3 letters or digits) or a name.`)
    } else if (judgeContacts[code]) {
      issue(`judge code ${code} is already used in row ${judgeContacts[code].row}.`)
    } else if (isEmail(email)) {
      const steward = readSteward(value, code, row, issue, warnings)
      judgeContacts[code] = {
        row,
        code,
        email,
        name: value('name') || undefined,
        phone: value('phone') || undefined,
        ...(steward && { steward }),
      }
    } else {
      issue(`email "${value('email')}" of judge ${code} is not a valid email address.`)
    }
  }

  reportUnmatchedJudges(data.judgeCodes, judgeContacts, warnings)
  return { ...data, judgeContacts, errors, warnings }
}

/** Maps the cat list and, when present, the judges sheet of a show workbook. */
export const mapWorkbook = ({ cats, judges }: { cats: SheetTable; judges?: SheetTable }) => {
  const data = mapRows(cats)
  return judges ? addJudges(data, judges) : data
}
