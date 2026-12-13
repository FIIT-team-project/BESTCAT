import type { Endpoint, PayloadRequest } from 'payload'

import type { Show } from '@/payload-types'
import { isAdmin } from '@/shared/access/is-admin'

import { renderCatsPDF } from '../pdf/render-pdf'
import { catsHTML, type ExportCat } from '../pdf/template'

const errorResponse = (status: number, message: string) =>
  Response.json({ errors: [{ message }] }, { status })

async function pdfResponse(
  req: PayloadRequest,
  cats: ExportCat[],
  show: Pick<Show, 'id' | 'show_name' | 'city' | 'country' | 'license_number'>,
) {
  try {
    const generatedAt = new Date()
    const pdf = await renderCatsPDF(catsHTML(cats, generatedAt, show))
    const prefix = `show-${show.id}-cats`
    return new Response(new Uint8Array(pdf), {
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': `attachment; filename="${prefix}-${generatedAt.toISOString().slice(0, 10)}.pdf"`,
        'Cache-Control': 'private, no-store',
        'X-Content-Type-Options': 'nosniff',
      },
    })
  } catch (error) {
    req.payload.logger.error({ err: error }, 'Show PDF export failed')
    return errorResponse(503, 'PDF export is unavailable. Please contact the administrator.')
  }
}

export const exportShowEndpoint: Endpoint = {
  path: '/:id/export-pdf',
  method: 'get',
  handler: async (req) => {
    if (!isAdmin({ req })) {
      return errorResponse(403, 'Only administrators can export cats.')
    }
    const id = Number(req.routeParams?.id)
    if (!Number.isSafeInteger(id) || id < 1) return errorResponse(400, 'Invalid show ID.')
    const { docs: shows } = await req.payload.find({
      collection: 'shows',
      where: { id: { equals: id } },
      limit: 1,
      depth: 0,
      select: { show_name: true, city: true, country: true, license_number: true },
      overrideAccess: false,
      req,
    })
    const show = shows[0]
    if (!show) return errorResponse(404, 'Show not found.')

    const catIDs = new Set<number>()
    let page = 1
    let hasNextPage: boolean
    do {
      const entries = await req.payload.find({
        collection: 'cat-event-entries',
        where: { 'event.show': { equals: id } },
        select: { cat: true },
        sort: 'id',
        limit: 1000,
        page,
        depth: 0,
        overrideAccess: false,
        req,
      })
      for (const entry of entries.docs) {
        catIDs.add(typeof entry.cat === 'object' ? entry.cat.id : entry.cat)
      }
      if (catIDs.size > 5000) {
        return errorResponse(422, 'PDF export supports up to 5,000 cats at a time.')
      }
      hasNextPage = entries.hasNextPage
      page++
    } while (hasNextPage)

    if (catIDs.size === 0) return errorResponse(400, 'There are no cats entered in this show.')
    const { docs } = await req.payload.find({
      collection: 'cats',
      where: { id: { in: [...catIDs] } },
      sort: ['catalog_number', 'id'],
      limit: 5000,
      depth: 1,
      select: {
        catalog_number: true,
        name: true,
        breed: true,
        color: true,
        sex: true,
        show_class: true,
        wcf_group: true,
        owner: true,
        wcf_id: true,
      },
      populate: { users: { name: true } },
      overrideAccess: false,
      req,
    })
    const cats = docs.map((cat) => ({
      catalog_number: cat.catalog_number,
      name: cat.name,
      breed: cat.breed,
      color: cat.color,
      sex: cat.sex,
      show_class: cat.show_class,
      wcf_group: cat.wcf_group,
      ownerName: typeof cat.owner === 'object' ? cat.owner?.name : undefined,
      wcf_id: cat.wcf_id,
    }))
    const { show_name, city, country, license_number } = show
    return pdfResponse(req, cats, { id: show.id, show_name, city, country, license_number })
  },
}
