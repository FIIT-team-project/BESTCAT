import { addDataAndFileToRequest, type Endpoint } from 'payload'

import { isAdmin } from '../access/isAdmin'
import { importShow, ShowImportError } from '@/lib/show-import/importShow'
import { findUsersByEmail } from '@/lib/show-import/contacts'
import { addExhibitors, readExhibitorList } from '@/lib/show-import/exhibitors'
import { mapWorkbook } from '@/lib/show-import/mapRows'
import { suggestSessionDates } from '@/lib/show-import/sessionDates'
import { readSpreadsheet, SpreadsheetError } from '@/lib/show-import/readSpreadsheet'
import type { ShowImportData, ShowImportOptions, ShowImportPreview } from '@/lib/show-import/types'

type ImportRequestBody = {
  /** `preview` only reads and checks the file; `import` writes the data. */
  mode?: 'preview' | 'import'
  options?: ShowImportOptions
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

/**
 * `POST /api/shows/:id/import` with a multipart body: `file` (the cat list, .xlsx), optionally
 * `exhibitors` (one or more exhibitor lists, .csv or .xlsx) and `_payload` (JSON `ImportRequestBody`).
 * Only administrators may call it.
 */
export const importShowEndpoint: Endpoint = {
  path: '/:id/import',
  method: 'post',
  handler: async (req) => {
    if (!isAdmin({ req })) return errorResponse(403, ['Only administrators can import shows.'])

    const id = Number(req.routeParams?.id)
    const show = Number.isInteger(id)
      ? await req.payload.findByID({ collection: 'shows', id, depth: 0, disableErrors: true, req })
      : null
    if (!show) return errorResponse(404, ['Show not found.'])

    await addDataAndFileToRequest(req)
    const body = (req.data ?? {}) as ImportRequestBody
    if (!req.file?.data) return errorResponse(400, ['Upload an .xlsx file.'])

    // Optional: exhibitor lists (.csv or .xlsx) with cat names and owners, e.g. one per show day.
    const exhibitorFiles = req.files?.exhibitors
    const exhibitors = (Array.isArray(exhibitorFiles) ? exhibitorFiles : [exhibitorFiles]).filter(
      (exhibitorFile) => exhibitorFile?.data,
    )

    let data: ShowImportData
    try {
      data = mapWorkbook(await readSpreadsheet(req.file.data))
      if (exhibitors.length > 0 && data.errors.length === 0) {
        const lists = []
        for (const exhibitorFile of exhibitors) {
          lists.push(await readExhibitorList(exhibitorFile!.data, exhibitorFile!.name))
        }
        data = addExhibitors(data, lists)
      }
    } catch (error) {
      if (error instanceof SpreadsheetError) return errorResponse(400, [error.message])
      throw error
    }

    if (body.mode !== 'import') {
      const { totalDocs: existingEvents } = await req.payload.count({
        collection: 'events',
        where: { and: [{ show: { equals: show.id } }, { event_type: { equals: 'table' } }] },
        req,
      })
      const ownerEmails = [
        ...new Set(data.cats.flatMap((cat) => (cat.owner ? [cat.owner.email] : []))),
      ]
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

      const preview: ShowImportPreview = {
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
              userId: users.get(email)?.id ?? null,
              ...(steward && {
                steward: { ...steward, userId: users.get(steward.email)?.id ?? null },
              }),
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
      return Response.json(preview)
    }

    if (!body.options) return errorResponse(400, ['Import options are missing.'])
    try {
      const result = await importShow(req.payload, { show, data, options: body.options, req })
      return Response.json(result)
    } catch (error) {
      if (error instanceof ShowImportError) return errorResponse(400, error.problems)
      throw error
    }
  },
}
