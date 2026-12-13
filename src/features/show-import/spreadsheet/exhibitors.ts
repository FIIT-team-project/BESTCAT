import { isEmail, normalizeHeader } from './columns'
import { decodeText, parseCsv } from './csv'
import type { SheetTable } from './map-rows'
import { findHeaderRow, readSheets, readTable, SpreadsheetError } from './read-spreadsheet'
import type { ShowImportCat, ShowImportContact, ShowImportData, ShowImportIssue } from '../types'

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

/** Breed, colour and sex from the exhibitor list that replace the cat list's values. */
type Corrections = Partial<Pick<ShowImportCat, 'breed' | 'color' | 'sex'>>

type Exhibitor = {
  list: number
  row: number
  catName: string
  owner?: ShowImportContact
  corrections: Corrections
}

/** What the exhibitor lists say about the cats, collected before the cats are updated. */
type Collected = {
  exhibitors: Map<number, Exhibitor>
  contacts: Map<string, ShowImportContact>
  damagedPhones: string[]
  warnings: ShowImportIssue[]
}

type ListRow = {
  list: number
  listName: string
  row: number
  value: (column: ExhibitorColumn) => string
}

const issue = (listName: string, message: string, row?: number): ShowImportIssue =>
  row ? { row, message: `${listName}: ${message}` } : { message: `${listName}: ${message}` }

function columnIndex(headers: string[]) {
  const index = new Map<ExhibitorColumn, number>()
  headers.forEach((header, position) => {
    const column = exhibitorColumnForHeader(header)
    if (column && !index.has(column)) index.set(column, position)
  })
  return index
}

/** The owner of a row, shared by all rows with the same email. */
function readOwner({ listName, row, value }: ListRow, number: number, collected: Collected) {
  const email = value('email').toLowerCase()
  if (!isEmail(email)) {
    if (!isEmpty(email)) {
      collected.warnings.push(
        issue(listName, `owner email "${value('email')}" of cat ${number} is not valid.`, row),
      )
    }
    return undefined
  }
  const phone = phoneNumber(value('phone'))
  if (phone === null) collected.damagedPhones.push(value('phone'))
  const owner = collected.contacts.get(email) ?? {
    email,
    name: isEmpty(value('ownerName')) ? undefined : ownerDisplayName(value('ownerName')),
    phone: phone ?? undefined,
  }
  collected.contacts.set(email, owner)
  return owner
}

/**
 * Breed, colour and sex that differ from the cat list. The exhibitor list comes straight from the
 * registration system, so its values replace the cat list's, which is put together by hand. A sex
 * that only leaves out the neuter status ("Female" for "Female (Spay)") is not a difference.
 */
function corrections(cat: ShowImportCat, value: (column: ExhibitorColumn) => string) {
  const found: Corrections = {}
  const messages: string[] = []
  const breed = value('breed')
  if (breed && !sameText(cat.breed, breed)) {
    found.breed = breed
    messages.push(`breed "${breed}" (cat list: "${cat.breed}")`)
  }
  const color = value('color')
  if (color && !sameText(cat.color, color)) {
    found.color = color
    messages.push(`colour "${color}" (cat list: "${cat.color}")`)
  }
  const sex = value('sex')
  if (sex && !normalizeHeader(cat.sex).startsWith(normalizeHeader(sex))) {
    found.sex = sex
    messages.push(`sex "${sex}" (cat list: "${cat.sex}")`)
  }
  return { found, messages }
}

/**
 * Collects one row. A cat in more than one list (e.g. on both show days) is the same cat: a later
 * list only fills in what an earlier one is missing, and a different owner is warned.
 */
function collectRow(
  listRow: ListRow,
  catsByNumber: Map<number, ShowImportCat>,
  collected: Collected,
) {
  const { list, listName, row, value } = listRow
  const number = Number(value('catalogNumber'))
  if (!Number.isInteger(number) || number < 1) {
    collected.warnings.push(
      issue(
        listName,
        `"No" must be a positive whole number, got "${value('catalogNumber')}".`,
        row,
      ),
    )
    return
  }
  const earlier = collected.exhibitors.get(number)
  if (earlier?.list === list) {
    collected.warnings.push(
      issue(listName, `catalog number ${number} is already used in row ${earlier.row}.`, row),
    )
    return
  }

  const owner = readOwner(listRow, number, collected)
  const catName = isEmpty(value('catName')) ? '' : value('catName')
  if (!earlier) {
    const cat = catsByNumber.get(number)
    const { found, messages } = cat ? corrections(cat, value) : { found: {}, messages: [] }
    collected.exhibitors.set(number, { list, row, catName, owner, corrections: found })
    if (messages.length > 0) {
      collected.warnings.push(
        issue(
          listName,
          `cat ${number} differs from the cat list; using ${messages.join(', ')}.`,
          row,
        ),
      )
    }
    return
  }
  if (earlier.owner && owner && earlier.owner.email !== owner.email) {
    collected.warnings.push(
      issue(
        listName,
        `cat ${number} has owner ${owner.email}, but ${earlier.owner.email} in an earlier ` +
          'list; the earlier one is used.',
        row,
      ),
    )
  }
  earlier.owner ??= owner
  earlier.catName ||= catName
}

function summaryWarnings(data: ShowImportData, collected: Collected, listName: string) {
  const { exhibitors, damagedPhones } = collected
  const catNumbers = new Set(data.cats.map((cat) => cat.catalogNumber))
  const missing = [...catNumbers].filter((number) => !exhibitors.has(number))
  const extra = [...exhibitors.keys()].filter((number) => !catNumbers.has(number))
  const withoutEmail = [...exhibitors]
    .filter(([, exhibitor]) => !exhibitor.owner)
    .map(([number]) => number)

  const warnings: ShowImportIssue[] = []
  if (missing.length > 0) {
    warnings.push(
      issue(
        listName,
        `no row for cats ${numberList(missing)}; they are imported without a name and owner.`,
      ),
    )
  }
  if (extra.length > 0) {
    warnings.push(
      issue(
        listName,
        `cats ${numberList(extra.sort((a, b) => a - b))} are not in the cat list and were ignored.`,
      ),
    )
  }
  if (withoutEmail.length > 0) {
    warnings.push(
      issue(
        listName,
        `cats ${numberList(withoutEmail)} have no owner email, so they get no owner.`,
      ),
    )
  }
  if (damagedPhones.length > 0) {
    warnings.push(
      issue(
        listName,
        `${damagedPhones.length} phone numbers look damaged (e.g. "${damagedPhones[0]}") and ` +
          'were not imported. Spreadsheet programs damage them when they are not saved as text.',
      ),
    )
  }
  return warnings
}

/**
 * Adds cat names and owners from the exhibitor lists (e.g. one per show day) to the cats of the
 * cat list, matched by catalog number. The exhibitor lists come straight from the registration
 * system, so their name, owner, breed, colour and sex replace the cat list's. The cat list stays
 * the source of the judging schedule, show class, WCF group and category; cats that are only in
 * the exhibitor lists have no place in the schedule and are reported as warnings.
 */
export function addExhibitors(
  data: ShowImportData,
  lists: SheetTable | SheetTable[],
): ShowImportData {
  const tables = Array.isArray(lists) ? lists : [lists]
  const catsByNumber = new Map(data.cats.map((cat) => [cat.catalogNumber, cat]))
  const collected: Collected = {
    exhibitors: new Map(),
    contacts: new Map(),
    damagedPhones: [],
    warnings: [],
  }

  for (const [list, { headers, rows }] of tables.entries()) {
    const listName = tables.length > 1 ? `Exhibitor list ${list + 1}` : 'Exhibitor list'
    const index = columnIndex(headers)
    for (const { row, cells } of rows) {
      if (cells.every((cell) => cell.trim() === '')) continue
      const value = (column: ExhibitorColumn) => {
        const position = index.get(column)
        return position === undefined ? '' : (cells[position] ?? '').trim()
      }
      collectRow({ list, listName, row, value }, catsByNumber, collected)
    }
  }

  const cats = data.cats.map((cat) => {
    const exhibitor = collected.exhibitors.get(cat.catalogNumber)
    if (!exhibitor) return cat
    // The exhibitor list wins: it comes straight from the registration system.
    return {
      ...cat,
      ...exhibitor.corrections,
      name: exhibitor.catName || cat.name,
      owner: exhibitor.owner ?? cat.owner,
    }
  })

  const listName = tables.length > 1 ? 'Exhibitor lists' : 'Exhibitor list'
  return {
    ...data,
    cats,
    warnings: [
      ...data.warnings,
      ...collected.warnings,
      ...summaryWarnings(data, collected, listName),
    ],
  }
}
