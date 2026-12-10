import { addDataAndFileToRequest, type Endpoint } from 'payload'

import { isAdmin } from '@/shared/access/is-admin'

import { importShow, ShowImportError } from '../data/import-show'
import { mapRows } from '../spreadsheet/map-rows'
import { readSpreadsheet, SpreadsheetError } from '../spreadsheet/read-spreadsheet'
import type { ShowImportData, ShowImportOptions, ShowImportPreview } from '../types'

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

const isUserId = (value: unknown): value is number =>
  typeof value === 'number' && Number.isSafeInteger(value) && value > 0

function isImportOptions(value: unknown): value is ShowImportOptions {
  if (!isRecord(value)) return false
  const { judges, stewards, sessionDates } = value
  return (
    isRecord(judges) &&
    Object.values(judges).every(isUserId) &&
    (stewards === undefined ||
      (isRecord(stewards) && Object.values(stewards).every((id) => id === null || isUserId(id)))) &&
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

/**
 * `POST /api/shows/:id/import` with a multipart body: `file` (.xlsx) and `_payload`
 * (JSON with the import mode and options). Only administrators may call it.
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
          select: {},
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
      data = mapRows(await readSpreadsheet(req.file.data))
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
      const preview: ShowImportPreview = {
        cats: data.cats.length,
        sessions: data.sessions,
        judgeCodes: data.judgeCodes,
        counts: countCats(data),
        errors: data.errors,
        warnings: data.warnings,
        existingEvents,
      }
      return Response.json(preview)
    }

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
