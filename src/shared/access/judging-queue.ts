import { notFound } from 'next/navigation'

import type { Event, User } from '@/payload-types'

import { isJudge } from './judge'
import { isSteward } from './is-steward'
import { requireUser } from './require-user'

export function canAccessJudgingQueue(event: Pick<Event, 'judge' | 'steward'>, user: User) {
  return isJudge(event, user) || isSteward(event, user)
}

export async function requireJudgingQueue(eventId: Event['id']) {
  const { payload, user } = await requireUser()
  const event = await payload.findByID({
    collection: 'events',
    id: eventId,
    user,
    overrideAccess: false,
    disableErrors: true,
    depth: 1,
    select: { name: true, event_type: true, show: true, judge: true, steward: true },
    populate: { shows: { show_name: true }, users: {} },
  })
  if (!event || !canAccessJudgingQueue(event, user)) notFound()

  return { payload, user, event, userIsJudge: isJudge(event, user) }
}
