import type { Access, PayloadRequest } from 'payload'

import type { User } from '@/payload-types'
import { staffEventVisibility } from '@/shared/access/event-assignments'
import { isAdmin } from '@/shared/access/is-admin'
import { hasRole } from '@/shared/access/roles'

export const manageEvent: Access = async ({ req, data }) => {
  if (isAdmin({ req })) return true
  if (req.user?.collection !== 'users' || !hasRole(req.user, 'chief-steward')) return false
  if (data?.show) {
    const { totalDocs } = await req.payload.count({
      collection: 'shows',
      where: { id: { equals: data.show }, chief_steward: { equals: req.user.id } },
      overrideAccess: true,
      req,
    })
    if (!totalDocs) return false
  }
  return { 'show.chief_steward': { equals: req.user.id } }
}

export const createEvent: Access = async ({ req, data }) => {
  if (isAdmin({ req })) return true
  if (req.user?.collection !== 'users' || !hasRole(req.user, 'chief-steward') || !data?.show)
    return false
  const { totalDocs } = await req.payload.count({
    collection: 'shows',
    where: { id: { equals: data.show }, chief_steward: { equals: req.user.id } },
    overrideAccess: true,
    req,
  })
  return totalDocs > 0
}

export async function findOwnedEventIds(req: PayloadRequest, user: User) {
  if (!hasRole(user, 'exhibitor')) return []

  // Resolve the owner's event IDs without applying entry or event access recursively.
  const { values } = await req.payload.findDistinct({
    collection: 'cat-event-entries',
    field: 'event',
    where: { 'cat.owner': { equals: user.id } },
    overrideAccess: true,
    req,
  })
  return values.flatMap(({ event }) => (typeof event === 'number' ? [event] : []))
}

export async function readableEventAssignments(req: PayloadRequest, user: User) {
  const assignments = staffEventVisibility(user)
  if (hasRole(user, 'exhibitor')) {
    assignments.push({ id: { in: await findOwnedEventIds(req, user) } })
  }
  return assignments
}

export const readEvent: Access = async ({ req }) => {
  if (isAdmin({ req })) return true
  if (req.user?.collection !== 'users') return false
  const assignments = await readableEventAssignments(req, req.user)
  return assignments.length ? { or: assignments } : false
}
