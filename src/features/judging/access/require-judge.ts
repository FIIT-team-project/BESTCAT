import { notFound } from 'next/navigation'

import type { Event } from '@/payload-types'

import { isEventRole } from '@/shared/access/is-event-role'
import { requireUser } from '@/shared/access/require-user'

export async function requireJudge(eventId: Event['id']) {
  const { payload, user } = await requireUser()
  const event = await payload.findByID({
    collection: 'events',
    id: eventId,
    user,
    overrideAccess: false,
    disableErrors: true,
    depth: 1,
  })
  if (!event || !isEventRole(event.judge, user)) notFound()

  return { payload, user, event }
}
