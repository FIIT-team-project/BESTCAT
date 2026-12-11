import { notFound } from 'next/navigation'

import type { Event, User } from '@/payload-types'

import { requireUser } from './require-user'
import { hasRole } from './roles'

export function isJudge({ judge }: Pick<Event, 'judge'>, user: User) {
  const judgeId = typeof judge === 'number' ? judge : judge?.id
  return hasRole(user, 'judge') && judgeId === user.id
}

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
  if (!event || !isJudge(event, user)) notFound()

  return { payload, user, event }
}
