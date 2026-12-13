import { addDataAndFileToRequest, type Endpoint, type PayloadRequest } from 'payload'

import { isAdmin } from '@/shared/access/is-admin'

import { findUsersByEmail } from '../data/contacts'
import { importShow, ShowImportError } from '../data/import-show'
import { addExhibitors, readExhibitorList } from '../spreadsheet/exhibitors'
import { mapWorkbook } from '../spreadsheet/map-rows'
import { readSpreadsheet, SpreadsheetError } from '../spreadsheet/read-spreadsheet'
import { suggestSessionDates } from '../spreadsheet/session-dates'
import {
  judgeFromFile,
  type ShowImportData,
  type ShowImportOptions,
  type ShowImportPreview,
} from '../types'

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

const isUserId = (value: unknown): value is number =>
  typeof value === 'number' && Number.isSafeInteger(value) && value > 0

const isUserChoice = (value: unknown) => isUserId(value) || value === judgeFromFile

function isImportOptions(value: unknown): value is ShowImportOptions {
  if (!isRecord(value)) return false
  const { judges, stewards, sessionDates } = value
  return (
    isRecord(judges) &&
    Object.values(judges).every(isUserChoice) &&
    (stewards === undefined ||
      (isRecord(stewards) &&
        Object.values(stewards).every((choice) => choice === null || isUserChoice(choice)))) &&
    isRecord(sessionDates) &&
    Object.values(sessionDates).every((date) => typeof date === 'string')
  )
}

/** Counts of cats per session and judge code, like the summary sheet of the spreadsheet. */
const countCats = (data: ShowImportData) =>
  Object.fromEntries(
    data.sessions.map((session) => [
      session,
      Object.fromEntries(
        data.judgeCodes.map((code) => [
          code,
          data.cats.filter((cat) => cat.judges[session] === code).length,
        ]),
      ),
    ]),
  )

const errorResponse = (status: number, messages: string[]) =>
  Response.json({ errors: messages.map((message) => ({ message })) }, { status })

/** The cat list and the optional exhibitor lists (e.g. one per show day), mapped to import data. */
async function readImportFiles(req: PayloadRequest, catList: Uint8Array) {
  const exhibitorFiles = req.files?.exhibitors
  const exhibitors = (Array.isArray(exhibitorFiles) ? exhibitorFiles : [exhibitorFiles]).filter(
    (exhibitorFile) => exhibitorFile?.data.length,
  )

  const data = mapWorkbook(await readSpreadsheet(catList))
  if (exhibitors.length === 0 || data.errors.length > 0) return data

  const lists = []
  for (const exhibitorFile of exhibitors) {
    lists.push(await readExhibitorList(exhibitorFile!.data, exhibitorFile!.name))
  }
  return addExhibitors(data, lists)
}

async function buildPreview(
  req: PayloadRequest,
  show: { id: number; start_date?: string | null; end_date?: string | null },
  data: ShowImportData,
): Promise<ShowImportPreview> {
  const { totalDocs: existingEvents } = await req.payload.count({
    collection: 'events',
    where: { and: [{ show: { equals: show.id } }, { event_type: { equals: 'table' } }] },
    req,
  })

  const ownerEmails = [...new Set(data.cats.flatMap((cat) => (cat.owner ? [cat.owner.email] : [])))]
  const judgeContacts = Object.values(data.judgeContacts)
  const users = await findUsersByEmail(
    req.payload,
    [
      ...new Set([
        ...ownerEmails,
        ...judgeContacts.flatMap((judge) =>
          judge.steward ? [judge.email, judge.steward.email] : [judge.email],
        ),
      ]),
    ],
    req,
  )
  const userId = (email: string) => users.get(email)?.id ?? null

  return {
    cats: data.cats.length,
    sessions: data.sessions,
    judgeCodes: data.judgeCodes,
    counts: countCats(data),
    judges: Object.fromEntries(
      judgeContacts.map(({ code, email, name, phone, steward }) => [
        code,
        {
          email,
          name,
          phone,
          userId: userId(email),
          ...(steward && { steward: { ...steward, userId: userId(steward.email) } }),
        },
      ]),
    ),
    suggestedDates: suggestSessionDates(data.sessions, show.start_date, show.end_date),
    owners: {
      cats: data.cats.filter((cat) => cat.owner).length,
      people: ownerEmails.length,
      existing: ownerEmails.filter((email) => users.has(email)).length,
      new: ownerEmails
        .filter((email) => !users.has(email))
        .map((email) => data.cats.find((cat) => cat.owner?.email === email)!.owner!),
    },
    errors: data.errors,
    warnings: data.warnings,
    existingEvents,
  }
}

/**
 * `POST /api/shows/:id/import` with a multipart body: `file` (the cat list, .xlsx), optionally
 * `exhibitors` (one or more exhibitor lists, .csv or .xlsx) and `_payload` (JSON with the import
 * mode and options). Only administrators may call it.
 */
export const importShowEndpoint: Endpoint = {
  path: '/:id/import',
  method: 'post',
  handler: async (req) => {
    if (!isAdmin({ req })) return errorResponse(403, ['Only administrators can import shows.'])

    const id = Number(req.routeParams?.id)
    const show = Number.isInteger(id)
      ? await req.payload.findByID({
          collection: 'shows',
          id,
          depth: 0,
          disableErrors: true,
          select: { start_date: true, end_date: true },
          req,
        })
      : null
    if (!show) return errorResponse(404, ['Show not found.'])

    await addDataAndFileToRequest(req)
    const body: unknown = req.data ?? {}
    if (!req.file?.data.length) return errorResponse(400, ['Upload an .xlsx file.'])
    if (
      !isRecord(body) ||
      (body.mode !== undefined && body.mode !== 'preview' && body.mode !== 'import')
    ) {
      return errorResponse(400, ['Choose preview or import.'])
    }

    let data: ShowImportData
    try {
      data = await readImportFiles(req, req.file.data)
    } catch (error) {
      if (error instanceof SpreadsheetError) return errorResponse(400, [error.message])
      throw error
    }

    if (body.mode !== 'import') return Response.json(await buildPreview(req, show, data))

    if (!isImportOptions(body.options))
      return errorResponse(400, ['Import options are missing or invalid.'])
    try {
      const result = await importShow(req.payload, { show, data, options: body.options, req })
      return Response.json(result)
    } catch (error) {
      if (error instanceof ShowImportError) return errorResponse(400, error.problems)
      throw error
    }
  },
}
