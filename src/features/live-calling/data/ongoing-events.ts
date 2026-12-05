import 'server-only'

import type { Payload } from 'payload'

import type { Show } from '@/payload-types'

export async function findOngoingEvents(payload: Payload, showId: Show['id']) {
  const { docs } = await payload.find({
    collection: 'events',
    overrideAccess: true,
    depth: 0,
    pagination: false,
    select: { name: true, event_type: true, event_date: true, event_time: true },
    where: { show: { equals: showId }, status: { equals: 'ongoing' } },
  })

  return docs.sort(
    (a, b) =>
      a.event_date.slice(0, 10).localeCompare(b.event_date.slice(0, 10)) ||
      (a.event_time ?? '24:00').localeCompare(b.event_time ?? '24:00') ||
      a.id - b.id,
  )
}
