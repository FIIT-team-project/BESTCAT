import { notFound } from 'next/navigation'

import type { Event } from '@/payload-types'

import { isEventRole } from '@/shared/access/is-event-role'
import { requireUser } from '@/shared/access/require-user'

export async function requireQueueEvent(eventId: Event['id']) {
  const { payload, user } = await requireUser()
  const event = await payload.findByID({
    collection: 'events',
    id: eventId,
    user,
    overrideAccess: false,
    disableErrors: true,
    depth: 1,
  })
  if (!event) notFound()

  const userIsJudge = isEventRole(event.judge, user)
  if (!userIsJudge && !isEventRole(event.steward, user)) notFound()

  return { payload, user, event, userIsJudge }
}
