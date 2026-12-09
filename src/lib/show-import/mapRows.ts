import {
  dataColumnForHeader,
  isEmail,
  isJudgeCode,
  isJudgeValue,
  judgeKey,
  judgeLabel,
  isTicked,
  judgeColumnForHeader,
  requiredColumns,
  showClassFor,
  showClassValues,
  wcfGroupForHeader,
  type DataColumn,
  type JudgeColumn,
} from './columns'
import { sessionWeekday } from './sessionDates'
import type {
  ShowImportCat,
  ShowImportContact,
  ShowImportData,
  ShowImportIssue,
  ShowImportJudge,
} from './types'

/** Cell values as text, with the spreadsheet row number of each row. */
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
  const parts = iso
    ? [iso[1], iso[2], iso[3]]
    : european
      ? [european[3], european[2], european[1]]
      : undefined
  if (!parts) return undefined

  const [year, month, day] = parts
  const date = `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`
  const parsed = new Date(`${date}T00:00:00Z`)
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().startsWith(date) ? date : undefined
}

/**
 * Maps the spreadsheet table to import data and collects every problem found.
 * Nothing is written anywhere; the result can be shown as a preview.
 */
export function mapRows({ headers, rows }: SheetTable): ShowImportData {
  const errors: ShowImportIssue[] = []
  const warnings: ShowImportIssue[] = []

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

  const dataRows = rows.filter(({ cells }) => cells.some((cell) => cell.trim() !== ''))

  // A judging session is any other column whose values all look like judge codes (A, B, …), or
  // a column named after a day or a session ("Sobota 1", "Session 2") holding judges' names.
  const sessionIndexes = otherIndexes.filter((index) => {
    const values = dataRows.map(({ cells }) => (cells[index] ?? '').trim()).filter(Boolean)
    if (values.length === 0) return false
    if (values.every(isJudgeCode)) return true
    const sessionHeader =
      sessionWeekday(headers[index]) !== undefined ||
      /^(session|posudzovanie)\b/i.test(headers[index].trim())
    return sessionHeader && values.every(isJudgeValue)
  })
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

  if (errors.length > 0) {
    return { cats: [], sessions, judgeCodes: [], judgeContacts: {}, errors, warnings }
  }

  const cats: ShowImportCat[] = []
  const judgeCodes = new Set<string>()
  const judgeLabels = new Map<string, string>()
  const rowsByCatalogNumber = new Map<number, number>()

  for (const { row, cells } of dataRows) {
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

    for (const column of ['breed', 'color', 'sex', 'showClass'] as const) {
      if (!value(column)) rowErrors.push(`"${columnLabels[column]}" is empty.`)
    }

    const showClass = showClassFor(value('showClass'))
    if (value('showClass') && !showClass) {
      rowErrors.push(
        `Show class "${value('showClass')}" is not one of: ${showClassValues.join(', ')}.`,
      )
    }

    let owner: ShowImportContact | undefined
    const ownerEmail = value('ownerEmail').toLowerCase()
    if (ownerEmail && !isEmail(ownerEmail)) {
      rowErrors.push(`Owner email "${value('ownerEmail')}" is not a valid email address.`)
    } else if (ownerEmail) {
      owner = {
        email: ownerEmail,
        name: value('ownerName') || undefined,
        phone: value('ownerPhone') || undefined,
      }
    } else if (value('ownerName') || value('ownerPhone')) {
      warnings.push({
        row,
        message: 'The owner has no email, so the cat was not linked to an owner.',
      })
    }

    const category = parsePositiveInteger(value('category'))
    if (category === undefined) {
      rowErrors.push(`"Kategória" must be a positive whole number, got "${value('category')}".`)
    }

    const tickedGroups = [...groupIndex].filter(([index]) => isTicked(cells[index] ?? ''))
    const groupColumn = value('wcfGroup')
    let wcfGroup = groupColumn
    if (tickedGroups.length > 1) {
      rowErrors.push(
        `More than one WCF group is ticked: ${tickedGroups.map(([, g]) => g).join(', ')}.`,
      )
    } else if (!groupColumn && tickedGroups.length === 1) {
      wcfGroup = tickedGroups[0][1]
    } else if (!groupColumn) {
      rowErrors.push('WCF group is empty.')
    } else if (tickedGroups.length === 1 && tickedGroups[0][1] !== groupColumn) {
      warnings.push({
        row,
        message: `"WCF Skupina" is "${groupColumn}" but "${tickedGroups[0][1]}" is ticked; using "${groupColumn}".`,
      })
    }

    const judges: Record<string, string> = {}
    sessionIndexes.forEach((index, sessionPosition) => {
      const written = (cells[index] ?? '').trim()
      if (!written) return
      // The same judge written slightly differently ("Gruhn Michael " vs "gruhn michael") is
      // one judge, shown as first written.
      const key = judgeKey(written)
      if (!judgeLabels.has(key)) judgeLabels.set(key, judgeLabel(written))
      const code = judgeLabels.get(key)!
      judges[sessions[sessionPosition]] = code
      judgeCodes.add(code)
    })
    if (Object.keys(judges).length === 0) {
      warnings.push({ row, message: 'The cat is not assigned to any judge.' })
    }

    let birthday: string | undefined
    if (value('birthday')) {
      birthday = parseDate(value('birthday'))
      if (!birthday) {
        warnings.push({
          row,
          message: `Birthday "${value('birthday')}" is not a date and was ignored.`,
        })
      }
    }

    if (
      rowErrors.length > 0 ||
      catalogNumber === undefined ||
      category === undefined ||
      showClass === undefined
    ) {
      errors.push(...rowErrors.map((message) => ({ row, message })))
      continue
    }

    cats.push({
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
    })
  }

  if (dataRows.length === 0) {
    errors.push({ message: 'The spreadsheet contains no cats.' })
  }

  return {
    cats,
    sessions,
    judgeCodes: [...judgeCodes].sort(),
    judgeContacts: {},
    errors,
    warnings,
  }
}

/**
 * Maps the optional judges sheet (code, name, email, phone) and adds its problems to `data`.
 * Judges are matched to session judge codes by their code.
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
    const value = (column: JudgeColumn) => {
      const position = index.get(column)
      return position === undefined ? '' : (cells[position] ?? '').trim()
    }
    if (cells.every((cell) => cell.trim() === '')) continue

    // A judge in the sheet is matched to the cat list by code or name, however it is written.
    const code = sessionJudges.get(judgeKey(value('code'))) ?? judgeLabel(value('code'))
    const email = value('email').toLowerCase()
    const issue = (message: string) => errors.push({ row, message: `Judges sheet: ${message}` })

    if (!isJudgeValue(value('code'))) {
      issue(`judge "${value('code')}" must be a code (1–3 letters or digits) or a name.`)
    } else if (judgeContacts[code]) {
      issue(`judge code ${code} is already used in row ${judgeContacts[code].row}.`)
    } else if (!isEmail(email)) {
      issue(`email "${value('email')}" of judge ${code} is not a valid email address.`)
    } else {
      const stewardEmail = value('stewardEmail').toLowerCase()
      let steward: ShowImportContact | undefined
      if (stewardEmail && !isEmail(stewardEmail)) {
        issue(
          `steward email "${value('stewardEmail')}" of judge ${code} is not a valid email address.`,
        )
      } else if (stewardEmail) {
        steward = {
          email: stewardEmail,
          name: value('stewardName') || undefined,
          phone: value('stewardPhone') || undefined,
        }
      } else if (value('stewardName') || value('stewardPhone')) {
        warnings.push({
          row,
          message: `Judges sheet: the steward of judge ${code} has no email; choose the steward by hand.`,
        })
      }

      judgeContacts[code] = {
        row,
        code,
        email,
        name: value('name') || undefined,
        phone: value('phone') || undefined,
        ...(steward && { steward }),
      }
    }
  }

  for (const code of data.judgeCodes) {
    if (!judgeContacts[code]) {
      warnings.push({
        message: `Judge ${code} is not in the judges sheet; choose the judge by hand.`,
      })
    }
  }
  for (const code of Object.keys(judgeContacts)) {
    if (!data.judgeCodes.includes(code)) {
      warnings.push({ message: `Judge ${code} from the judges sheet has no cats assigned.` })
    }
  }

  return { ...data, judgeContacts, errors, warnings }
}

/** Maps the cat list and, when present, the judges sheet of a show workbook. */
export const mapWorkbook = ({ cats, judges }: { cats: SheetTable; judges?: SheetTable }) => {
  const data = mapRows(cats)
  return judges ? addJudges(data, judges) : data
}
