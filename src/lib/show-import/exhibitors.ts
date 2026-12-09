import { isEmail, normalizeHeader } from './columns'
import { decodeText, parseCsv } from './csv'
import type { SheetTable } from './mapRows'
import { findHeaderRow, readSheets, readTable, SpreadsheetError } from './readSpreadsheet'
import type { ShowImportContact, ShowImportData, ShowImportIssue } from './types'

/**
 * The exhibitor list the organizer downloads from the show registration page: one row per cat
 * with its catalog number, name and owner. Accepted headers, already normalized.
 */
export const exhibitorColumns = {
  catalogNumber: ['no', 'number', 'catalog number', 'cislo'],
  catName: ['cat name', 'name', 'meno macky'],
  ownerName: ['owner name (last, first)', 'owner name', 'owner', 'majitel', 'meno majitela'],
  email: ['email', 'e-mail', 'owner email'],
  phone: ['phone', 'phone number', 'telefon', 'tel', 'owner phone'],
  breed: ['breed', 'plemeno'],
  color: ['color', 'colour', 'farba'],
  sex: ['sex', 'pohlavie'],
} as const

type ExhibitorColumn = keyof typeof exhibitorColumns

const exhibitorColumnForHeader = (header: string): ExhibitorColumn | undefined => {
  const normalized = normalizeHeader(header)
  return (Object.keys(exhibitorColumns) as ExhibitorColumn[]).find((column) =>
    (exhibitorColumns[column] as readonly string[]).includes(normalized),
  )
}

const isExhibitorHeaderRow = (cells: string[]) => {
  const columns = new Set(cells.map(exhibitorColumnForHeader))
  return columns.has('catalogNumber') && columns.has('email')
}

const headerSearchRows = 20

/** Reads the exhibitor list from a .csv or .xlsx file. */
export async function readExhibitorList(data: Uint8Array, fileName: string): Promise<SheetTable> {
  const notFound = new SpreadsheetError(
    'The exhibitor list has no header row with "No" and "Email" columns.',
  )

  if (fileName.toLowerCase().endsWith('.xlsx')) {
    let sheets
    try {
      sheets = await readSheets(data)
    } catch {
      throw new SpreadsheetError('The exhibitor list is not a valid .xlsx spreadsheet.')
    }
    for (const sheet of sheets) {
      const header = findHeaderRow(sheet, isExhibitorHeaderRow)
      if (header) return readTable(sheet, header)
    }
    throw notFound
  }

  const lines = parseCsv(decodeText(data))
  const headerIndex = lines.slice(0, headerSearchRows).findIndex(isExhibitorHeaderRow)
  if (headerIndex === -1) throw notFound
  const columnCount = Math.max(...lines.map((cells) => cells.length))
  const pad = (cells: string[]) =>
    Array.from({ length: columnCount }, (_, index) => cells[index] ?? '')
  return {
    headers: pad(lines[headerIndex]),
    rows: lines.slice(headerIndex + 1).map((cells, index) => ({
      row: headerIndex + index + 2,
      cells: pad(cells),
    })),
  }
}

/** "Novák, Ján" → "Ján Novák"; names without exactly one comma are kept as they are. */
const ownerDisplayName = (name: string) => {
  const parts = name.split(',').map((part) => part.trim())
  return parts.length === 2 && parts[0] && parts[1] ? `${parts[1]} ${parts[0]}` : name.trim()
}

const isEmpty = (value: string) => value === '' || value === '-'

/**
 * A usable phone number, or undefined. Spreadsheet programs turn numbers like +421-911… into
 * negative or shortened numbers; such values are rejected rather than imported wrong.
 */
const phoneNumber = (value: string): string | undefined | null => {
  if (isEmpty(value)) return undefined
  return /^\+?\d[\d ()/-]{5,}$/.test(value) ? value : null
}

const sameText = (a: string, b: string) =>
  normalizeHeader(a).replace(/\s/g, '') === normalizeHeader(b).replace(/\s/g, '')

const numberList = (numbers: number[]) =>
  numbers.length > 15
    ? `${numbers.slice(0, 15).join(', ')} and ${numbers.length - 15} more`
    : numbers.join(', ')

/**
 * Adds cat names and owners from the exhibitor list to the cats of the cat list, matched by
 * catalog number. Values already in the cat list win. Everything that does not match is reported
 * as a warning: the cat list stays the source of the judging schedule.
 */
export function addExhibitors(
  data: ShowImportData,
  lists: SheetTable | SheetTable[],
): ShowImportData {
  const tables = Array.isArray(lists) ? lists : [lists]
  const warnings: ShowImportIssue[] = [...data.warnings]
  let listName = 'Exhibitor list'
  const warn = (message: string, row?: number) =>
    warnings.push(
      row ? { row, message: `${listName}: ${message}` } : { message: `${listName}: ${message}` },
    )

  type Exhibitor = { list: number; row: number; catName: string; owner?: ShowImportContact }
  const exhibitors = new Map<number, Exhibitor>()
  const contacts = new Map<string, ShowImportContact>()
  const damagedPhones: string[] = []
  const mismatches: { list: string; row: number; message: string }[] = []
  const catsByNumber = new Map(data.cats.map((cat) => [cat.catalogNumber, cat]))

  // Several lists, e.g. one per show day, are merged: a cat in more than one list is the same cat,
  // and a later list only fills in what an earlier one is missing.
  for (const [list, { headers, rows }] of tables.entries()) {
    listName = tables.length > 1 ? `Exhibitor list ${list + 1}` : 'Exhibitor list'
    const index = new Map<ExhibitorColumn, number>()
    headers.forEach((header, position) => {
      const column = exhibitorColumnForHeader(header)
      if (column && !index.has(column)) index.set(column, position)
    })

    for (const { row, cells } of rows) {
      const value = (column: ExhibitorColumn) => {
        const position = index.get(column)
        return position === undefined ? '' : (cells[position] ?? '').trim()
      }
      if (cells.every((cell) => cell.trim() === '')) continue

      const number = Number(value('catalogNumber'))
      if (!Number.isInteger(number) || number < 1) {
        warn(
          `"No" must be a positive whole number, got "${value('catalogNumber')}"; row skipped.`,
          row,
        )
        continue
      }
      const earlier = exhibitors.get(number)
      if (earlier?.list === list) {
        warn(`catalog number ${number} is already used in row ${earlier.row}.`, row)
        continue
      }

      const email = value('email').toLowerCase()
      let owner: ShowImportContact | undefined
      if (isEmail(email)) {
        const phone = phoneNumber(value('phone'))
        if (phone === null) damagedPhones.push(value('phone'))
        owner = contacts.get(email) ?? {
          email,
          name: isEmpty(value('ownerName')) ? undefined : ownerDisplayName(value('ownerName')),
          phone: phone ?? undefined,
        }
        contacts.set(email, owner)
      } else if (!isEmpty(email)) {
        warn(`owner email "${value('email')}" of cat ${number} is not a valid email address.`, row)
      }
      const catName = isEmpty(value('catName')) ? '' : value('catName')

      if (earlier) {
        if (earlier.owner && owner && earlier.owner.email !== owner.email) {
          warn(
            `cat ${number} has owner ${owner.email}, but ${earlier.owner.email} in an earlier ` +
              'list; the earlier one is used.',
            row,
          )
        }
        earlier.owner ??= owner
        earlier.catName ||= catName
        continue
      }
      exhibitors.set(number, { list, row, catName, owner })

      const cat = catsByNumber.get(number)
      if (cat) {
        const differences = (
          [
            ['breed', cat.breed, value('breed')],
            ['colour', cat.color, value('color')],
          ] as const
        )
          .filter(
            ([, catList, exhibitorList]) => exhibitorList && !sameText(catList, exhibitorList),
          )
          .map(
            ([field, catList, exhibitorList]) =>
              `${field} "${exhibitorList}" (cat list: "${catList}")`,
          )
        const sex = value('sex')
        if (sex && !normalizeHeader(cat.sex).startsWith(normalizeHeader(sex))) {
          differences.push(`sex "${sex}" (cat list: "${cat.sex}")`)
        }
        if (differences.length > 0) {
          mismatches.push({
            list: listName,
            row,
            message: `cat ${number} has ${differences.join(', ')}.`,
          })
        }
      }
    }
  }
  listName = tables.length > 1 ? 'Exhibitor lists' : 'Exhibitor list'
  const withoutEmail = [...exhibitors]
    .filter(([, exhibitor]) => !exhibitor.owner)
    .map(([number]) => number)

  const cats = data.cats.map((cat) => {
    const exhibitor = exhibitors.get(cat.catalogNumber)
    if (!exhibitor) return cat
    return {
      ...cat,
      name: cat.name ?? (exhibitor.catName || undefined),
      owner: cat.owner ?? exhibitor.owner,
    }
  })

  for (const { list, row, message } of mismatches)
    warnings.push({ row, message: `${list}: ${message}` })

  const missing = data.cats
    .map((cat) => cat.catalogNumber)
    .filter((number) => !exhibitors.has(number))
  if (missing.length > 0) {
    warn(`no row for cats ${numberList(missing)}; they are imported without a name and owner.`)
  }
  const extra = [...exhibitors.keys()].filter((number) => !catsByNumber.has(number))
  if (extra.length > 0) {
    warn(
      `cats ${numberList(extra.sort((a, b) => a - b))} are not in the cat list and were ignored.`,
    )
  }
  if (withoutEmail.length > 0) {
    warn(`cats ${numberList(withoutEmail)} have no owner email, so they get no owner.`)
  }
  if (damagedPhones.length > 0) {
    warn(
      `${damagedPhones.length} phone numbers look damaged (e.g. "${damagedPhones[0]}") and were ` +
        'not imported. Spreadsheet programs damage them when they are not saved as text.',
    )
  }

  return { ...data, cats, warnings }
}
