import 'server-only'

import type { Payload } from 'payload'

import type { Show } from '@/payload-types'

export async function findScheduledEvents(payload: Payload, showId: Show['id']) {
  const { docs } = await payload.find({
    collection: 'events',
    overrideAccess: true,
    depth: 0,
    pagination: false,
    select: { name: true, status: true, event_date: true, event_time: true },
    where: { show: { equals: showId } },
  })

  const events = docs.map((event) => ({
    ...event,
    day: event.event_date.slice(0, 10),
  }))
  return events.sort(
    (a, b) =>
      a.day.localeCompare(b.day) ||
      (a.event_time ?? '24:00').localeCompare(b.event_time ?? '24:00') ||
      a.id - b.id,
  )
}
