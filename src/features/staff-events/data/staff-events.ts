import 'server-only'

import type { Payload } from 'payload'

import type { Show, User } from '@/payload-types'

export async function findStaffEvents(
  payload: Payload,
  user: User,
  showId: Show['id'],
  isChiefSteward: boolean,
) {
  const { docs: events } = await payload.find({
    collection: 'events',
    user,
    overrideAccess: false,
    where: {
      show: { equals: showId },
      ...(!isChiefSteward && {
        or: [{ judge: { equals: user.id } }, { steward: { equals: user.id } }],
      }),
    },
    sort: ['-event_date', '-event_time'],
    pagination: false,
    depth: 1,
    select: {
      name: true,
      event_date: true,
      event_time: true,
      status: true,
      judge: true,
      steward: true,
    },
    populate: { users: { name: true } },
  })

  return events
}
