/** Lowercase, without diacritics, dots and repeated whitespace; dashes unified. */
export const normalizeHeader = (value: string) =>
  value
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[‐-―]/g, '-')
    .replace(/\./g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase()

/**
 * Accepted headers of the data columns, already normalized.
 * Columns are matched by header, so their order in the spreadsheet does not matter.
 */
const dataColumns = {
  catalogNumber: ['no', 'number', 'catalog number', 'cislo'],
  breed: ['breed', 'plemeno'],
  color: ['colour', 'color', 'farba'],
  sex: ['sex', 'pohlavie'],
  showClass: ['show class', 'trieda'],
  category: ['kategoria', 'category'],
  wcfGroup: ['wcf skupina', 'wcf group', 'skupina', 'group'],
  // Optional columns, not present in the current spreadsheet.
  name: ['name', 'meno', 'cat name'],
  birthday: ['birthday', 'date of birth', 'datum narodenia'],
  wcfId: ['wcf id'],
  ownerEmail: ['owner email', 'owner e-mail', 'email majitela', 'e-mail majitela'],
  ownerName: ['owner', 'owner name', 'majitel', 'meno majitela'],
  ownerPhone: ['owner phone', 'telefon majitela', 'tel majitela'],
} as const

export type DataColumn = keyof typeof dataColumns

export const requiredColumns = [
  'catalogNumber',
  'breed',
  'color',
  'sex',
  'showClass',
  'category',
] as const satisfies DataColumn[]

/**
 * One-hot columns repeating the WCF group of the cat with a tick.
 * They are only used to validate or replace the WCF group column.
 */
const wcfGroupColumns = [
  'Adult',
  'Adult Honour',
  'Neutered adult',
  'Neutered Honour',
  'Veteran',
  'Junior (6–10 months)',
  'Neutered junior (6–10 months)',
  'Kitten (3–6 months)',
  'Neutered Kitten (3–6 months)',
  'Household pet',
  'Litter',
  'Novice',
  'Out of competition',
]

const normalizedGroupColumns = new Map(wcfGroupColumns.map((name) => [normalizeHeader(name), name]))

/** The WCF group named by a one-hot column header, if it is one. */
export const wcfGroupForHeader = (header: string) =>
  normalizedGroupColumns.get(normalizeHeader(header))

/** The data column a header belongs to, if any. */
export const dataColumnForHeader = (header: string): DataColumn | undefined => {
  const normalized = normalizeHeader(header)
  return (Object.keys(dataColumns) as DataColumn[]).find((column) =>
    (dataColumns[column] as readonly string[]).includes(normalized),
  )
}

/** Any of ✓, ✔, X, x, 1, yes, TRUE marks a ticked cell; blanks and 0/no/false do not. */
export const isTicked = (value: string) => {
  const normalized = value.trim().toLowerCase()
  return normalized !== '' && !['0', '-', 'no', 'nie', 'false'].includes(normalized)
}

/** Judge codes in session columns are short, e.g. A or J12. */
export const isJudgeCode = (value: string) => /^[a-z0-9]{1,3}$/i.test(value.trim())

/** A judge's name written in a session column instead of a code, e.g. "Cornelia Hungerecker". */
export const isJudgeName = (value: string) => /^\p{L}[\p{L} .'’-]{1,79}$/u.test(value.trim())

/** How a judge is written in the file: a code (A, B, …) or a name. */
export const isJudgeValue = (value: string) => isJudgeCode(value) || isJudgeName(value)

/** Compares judges written slightly differently: case, diacritics and spaces do not matter. */
export const judgeKey = (value: string) =>
  normalizeHeader(value)
    .replace(/[\s.'’-]+/g, ' ')
    .trim()

/** The judge as shown in the app: codes in capitals, names as written with single spaces. */
export const judgeLabel = (value: string) => {
  const trimmed = value.trim().replace(/\s+/g, ' ')
  return isJudgeCode(trimmed) ? trimmed.toUpperCase() : trimmed
}

/** One @, something before it, and a domain with a dot that is not at either end. */
export const isEmail = (value: string) => {
  if (/\s/.test(value)) return false
  const at = value.indexOf('@')
  if (at < 1 || at !== value.lastIndexOf('@')) return false
  const domain = value.slice(at + 1)
  const dot = domain.lastIndexOf('.')
  return dot > 0 && dot < domain.length - 1
}

export const isHeaderRow = (cells: string[]) => {
  const columns = new Set(cells.map(dataColumnForHeader))
  return columns.has('catalogNumber') && columns.has('breed')
}

/** Accepted headers of the optional judges sheet, already normalized. */
const judgeColumns = {
  code: ['code', 'judge code', 'kod', 'pismeno'],
  name: ['name', 'meno', 'judge', 'posudzovatel'],
  email: ['email', 'e-mail', 'mail'],
  phone: ['phone', 'phone number', 'telefon', 'tel', 'telefonne cislo'],
  stewardName: ['steward', 'steward name', 'meno stewarda'],
  stewardEmail: ['steward email', 'steward e-mail', 'email stewarda', 'e-mail stewarda'],
  stewardPhone: ['steward phone', 'telefon stewarda'],
} as const

export type JudgeColumn = keyof typeof judgeColumns

export const judgeColumnForHeader = (header: string): JudgeColumn | undefined => {
  const normalized = normalizeHeader(header)
  return (Object.keys(judgeColumns) as JudgeColumn[]).find((column) =>
    (judgeColumns[column] as readonly string[]).includes(normalized),
  )
}

/** True for the header row of the judges sheet. */
export const isJudgesHeaderRow = (cells: string[]) => {
  const columns = new Set(cells.map(judgeColumnForHeader))
  return columns.has('code') && columns.has('email')
}
