import type { Access, AccessResult, FieldAccess, Where } from 'payload'

import type { CatEventEntry, User } from '@/payload-types'
import { staffEventAssignments } from '@/shared/access/event-assignments'
import { isAdmin } from '@/shared/access/is-admin'
import { hasRole } from '@/shared/access/roles'

function ownerAndChiefAssignments(user: User): Where[] {
  const assignments: Where[] = []
  if (hasRole(user, 'exhibitor')) assignments.push({ 'cat.owner': { equals: user.id } })
  if (hasRole(user, 'chief-steward')) {
    assignments.push({ 'event.show.chief_steward': { equals: user.id } })
  }
  return assignments
}

function writesRating(data: Partial<CatEventEntry>) {
  return (
    data.cat_status === 'rated' ||
    ['score', 'place', 'title'].some((field) => Object.hasOwn(data, field))
  )
}

function ratingAccess(user: User, data: Partial<CatEventEntry>): AccessResult {
  if (
    !hasRole(user, 'judge') ||
    data.cat_status !== 'rated' ||
    Object.keys(data).some((key) => !['cat_status', 'score', 'place', 'title'].includes(key))
  )
    return false

  return {
    'event.judge': { equals: user.id },
    cat_status: { in: ['called', 'exhibited', 'rated'] },
  }
}

const allowedTransitions: Partial<
  Record<CatEventEntry['cat_status'], CatEventEntry['cat_status'][]>
> = {
  called: ['registered', 'waiting', 'absent'],
  absent: ['called'],
  waiting: ['called', 'absent'],
}

export const readRating: FieldAccess = async ({ req, id }) => {
  if (isAdmin({ req })) return true
  if (req.user?.collection !== 'users' || id == null) return false
  const assignments = ownerAndChiefAssignments(req.user)
  if (hasRole(req.user, 'judge')) assignments.push({ 'event.judge': { equals: req.user.id } })
  if (!assignments.length) return false
  const { totalDocs } = await req.payload.count({
    collection: 'cat-event-entries',
    where: { id: { equals: id }, or: assignments },
    overrideAccess: true,
    req,
  })
  return totalDocs > 0
}

export const readQueueNumber: FieldAccess = async ({ req, id }) => {
  if (isAdmin({ req })) return true
  if (req.user?.collection !== 'users') return false
  // Payload checks field access without a document when validating the queue sort.
  if (id == null) return true
  const assignments = ownerAndChiefAssignments(req.user)
  if (!assignments.length) return false
  const { totalDocs } = await req.payload.count({
    collection: 'cat-event-entries',
    where: { id: { equals: id }, or: assignments },
    overrideAccess: true,
    req,
  })
  return totalDocs > 0
}

export const readCatEventEntry: Access = ({ req }) => {
  if (isAdmin({ req })) return true
  const { user } = req
  if (user?.collection !== 'users') return false

  const assignments = [...staffEventAssignments(user, 'event'), ...ownerAndChiefAssignments(user)]
  return assignments.length ? { or: assignments } : false
}

export const createCatEventEntry: Access = async ({ req, data }) => {
  if (isAdmin({ req })) return true
  if (req.user?.collection !== 'users' || !hasRole(req.user, 'chief-steward') || !data?.event)
    return false
  if (writesRating(data)) return false
  const { totalDocs } = await req.payload.count({
    collection: 'events',
    where: { id: { equals: data.event }, 'show.chief_steward': { equals: req.user.id } },
    overrideAccess: true,
    req,
  })
  return totalDocs > 0
}

export const deleteCatEventEntry: Access = ({ req }) => {
  if (isAdmin({ req })) return true
  if (req.user?.collection !== 'users' || !hasRole(req.user, 'chief-steward')) return false
  return { 'event.show.chief_steward': { equals: req.user.id } }
}

export const updateCatEventEntry: Access<CatEventEntry> = async ({
  req,
  data,
}): Promise<AccessResult> => {
  if (isAdmin({ req })) return true
  const { user } = req
  if (user?.collection !== 'users') return false

  if (data && writesRating(data)) return ratingAccess(user, data)

  const chief = hasRole(user, 'chief-steward') && {
    'event.show.chief_steward': { equals: user.id },
  }
  if (data?.event) {
    if (!chief) return false
    const eventId = typeof data.event === 'number' ? data.event : data.event.id
    const { totalDocs } = await req.payload.count({
      collection: 'events',
      where: { id: { equals: eventId }, 'show.chief_steward': { equals: user.id } },
      overrideAccess: true,
      req,
    })
    return totalDocs > 0 && chief
  }
  const previous = data?.cat_status && allowedTransitions[data.cat_status]
  const assignments = staffEventAssignments(user, 'event')
  if (
    !previous ||
    !assignments.length ||
    Object.keys(data ?? {}).some((key) => !['cat_status', 'called_at'].includes(key))
  )
    return chief
  return {
    or: [
      ...(chief ? [chief] : []),
      { and: [{ or: assignments }, { cat_status: { in: previous } }] },
    ],
  }
}
