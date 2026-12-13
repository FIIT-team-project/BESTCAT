import type { ShowClass } from '@/collections/cats'

/** Option value telling the import to take a judge or steward from the judges sheet. */
export const judgeFromFile = 'from-file'

/** A person from the spreadsheet, matched to a user by email. */
export type ShowImportContact = {
  email: string
  name?: string
  phone?: string
}

/** A judge from the optional judges sheet. */
export type ShowImportJudge = ShowImportContact & {
  /** Spreadsheet row number in the judges sheet. */
  row: number
  code: string
  /** The judge's steward, when the judges sheet has steward columns. */
  steward?: ShowImportContact
}

/** One cat row of the show import spreadsheet. */
export type ShowImportCat = {
  /** Spreadsheet row number, for error messages. */
  row: number
  catalogNumber: number
  breed: string
  color: string
  sex: string
  showClass: ShowClass
  wcfGroup: string
  category: number
  /** Optional columns, imported when the spreadsheet contains them. */
  name?: string
  birthday?: string
  wcfId?: string
  /** Owner of the cat; the owner is linked or created only when the email is present. */
  owner?: ShowImportContact
  /** Judge (code or name) per session, e.g. `{ 'Sobota 1': 'B', 'Nedeľa 2': 'D' }`. */
  judges: Record<string, string>
}

export type ShowImportIssue = {
  /** Spreadsheet row number; absent for problems with the whole file. */
  row?: number
  message: string
}

/** The spreadsheet mapped to plain data, before anything is written to the database. */
export type ShowImportData = {
  cats: ShowImportCat[]
  /** Session column headers in spreadsheet order, e.g. `['Sobota 1', 'Sobota 2', ...]`. */
  sessions: string[]
  /** Judges used in the session columns, sorted, e.g. `['A', 'B', 'C', 'D']` or names. */
  judgeCodes: string[]
  /** Judges from the optional judges sheet, by judge code. */
  judgeContacts: Record<string, ShowImportJudge>
  /** Problems that block the import. */
  errors: ShowImportIssue[]
  /** Problems worth showing, which do not block the import. */
  warnings: ShowImportIssue[]
}

/** Choices the admin makes before importing. */
export type ShowImportOptions = {
  /**
   * Judge for each judge code: a user ID, or `'from-file'` to use the judges sheet
   * (the user with that email, created when it does not exist yet).
   */
  judges: Record<string, number | typeof judgeFromFile>
  /**
   * Optional steward for each judge code: a user ID, or `'from-file'` to use the steward from the
   * judges sheet.
   */
  stewards?: Record<string, number | typeof judgeFromFile | null | undefined>
  /** Date (YYYY-MM-DD) of each session. */
  sessionDates: Record<string, string>
}

export type ShowImportResult = {
  cats: number
  events: number
  entries: number
  /** Users created for judges, stewards and owners that did not exist yet. */
  createdUsers: number
  /** New users who were sent the email to set their password. */
  invitedUsers: number
  /** Cats linked to an owner. */
  catsWithOwner: number
  /** Number of previously imported events of the show that were replaced. */
  replacedEvents: number
}

/** A judge or steward from the judges sheet, with the ID of the existing user, if any. */
export type ShowImportPreviewContact = ShowImportContact & { userId: number | null }

/** What `Check files` returns: the mapped spreadsheet, without writing anything. */
export type ShowImportPreview = Omit<ShowImportData, 'cats' | 'judgeContacts'> & {
  cats: number
  /** Cats per session and judge code. */
  counts: Record<string, Record<string, number>>
  /** Judges from the judges sheet, by judge code. */
  judges: Record<string, ShowImportPreviewContact & { steward?: ShowImportPreviewContact }>
  /** Dates of sessions named after a day, worked out from the show's start and end date. */
  suggestedDates: Record<string, string>
  owners: {
    /** Cats with an owner email. */
    cats: number
    /** Different owner emails. */
    people: number
    /** Owner emails that already belong to a user. */
    existing: number
    /** Owners without a user yet; the import creates them and emails them. */
    new: ShowImportContact[]
  }
  existingEvents: number
}
