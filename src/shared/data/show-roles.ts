import 'server-only'

import type { Payload } from 'payload'
import { cache } from 'react'

import type { Show, User } from '@/payload-types'

export type ShowRole = 'exhibitor' | 'judge' | 'steward' | 'chief-steward'

export const findShowRoles = cache(async (payload: Payload, user: User, showId?: Show['id']) => {
  const roles: ShowRole[] = []
  if (showId === undefined) return roles

  const [entries, assignments, chief] = await Promise.all([
    payload.count({
      collection: 'cat-event-entries',
      user,
      overrideAccess: false,
      where: { 'event.show': { equals: showId }, 'cat.owner': { equals: user.id } },
    }),
    payload.find({
      collection: 'events',
      user,
      overrideAccess: false,
      depth: 0,
      pagination: false,
      select: { judge: true, steward: true },
      where: {
        show: { equals: showId },
        or: [{ judge: { equals: user.id } }, { steward: { equals: user.id } }],
      },
    }),
    payload.count({
      collection: 'shows',
      user,
      overrideAccess: false,
      where: { id: { equals: showId }, chief_steward: { equals: user.id } },
    }),
  ])

  if (entries.totalDocs > 0) roles.push('exhibitor')
  if (assignments.docs.some((event) => event.judge === user.id)) roles.push('judge')
  if (assignments.docs.some((event) => event.steward === user.id)) roles.push('steward')
  if (chief.totalDocs > 0) roles.push('chief-steward')
  return roles
})
