import 'server-only'

import type { Payload } from 'payload'

import type { Show } from '@/payload-types'
import { findActiveShow } from '@/shared/data/find-active-show'
import { getPayloadClient } from '@/shared/data/get-payload-client'

export async function findScheduledEvents(payload: Payload, showId: Show['id']) {
  const { docs } = await payload.find({
    collection: 'events',
    overrideAccess: true,
    depth: 0,
    pagination: false,
    select: { name: true, status: true, event_date: true, event_time: true },
    where: { show: { equals: showId } },
  })

  const events = docs.map(({ id, name, status, event_date, event_time }) => ({
    id,
    name,
    status,
    day: event_date.slice(0, 10),
    event_time,
  }))
  return events.sort(
    (a, b) =>
      a.day.localeCompare(b.day) ||
      (a.event_time ?? '24:00').localeCompare(b.event_time ?? '24:00') ||
      a.id - b.id,
  )
}

export async function getShowSchedule() {
  const payload = await getPayloadClient()
  const show = await findActiveShow(payload)
  return {
    hasActiveShow: !!show,
    events: show ? await findScheduledEvents(payload, show.id) : [],
  }
}
