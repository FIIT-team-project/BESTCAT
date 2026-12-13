import 'server-only'

import type { Payload } from 'payload'

import type { Show } from '@/payload-types'
import { findActiveShow } from '@/shared/data/find-active-show'
import { getPayloadClient } from '@/shared/data/get-payload-client'

import { findPublicTableQueues } from './public-queues'

export async function findOngoingEvents(payload: Payload, showId: Show['id']) {
  const { docs } = await payload.find({
    collection: 'events',
    overrideAccess: true,
    depth: 0,
    pagination: false,
    select: { name: true, event_type: true, event_date: true, event_time: true },
    where: { show: { equals: showId }, status: { equals: 'ongoing' } },
  })

  return docs
    .sort(
      (a, b) =>
        a.event_date.slice(0, 10).localeCompare(b.event_date.slice(0, 10)) ||
        (a.event_time ?? '24:00').localeCompare(b.event_time ?? '24:00') ||
        a.id - b.id,
    )
    .map(({ id, name, event_type }) => ({ id, name, event_type }))
}

export async function getCallingBoard() {
  const payload = await getPayloadClient()
  const show = await findActiveShow(payload)
  if (!show) return { hasActiveShow: false, events: [] }

  const events = await findOngoingEvents(payload, show.id)
  const queues = await findPublicTableQueues(
    payload,
    events.filter((event) => event.event_type === 'table').map((event) => event.id),
  )

  return {
    hasActiveShow: true,
    events: events.map(({ id, name }) => ({ id, name, queue: queues.get(id) })),
  }
}
