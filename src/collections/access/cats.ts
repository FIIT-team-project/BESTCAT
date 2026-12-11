import type { Access, FieldAccess, Where } from 'payload'

import { staffEventAssignments } from '@/shared/access/event-assignments'
import { hasRole } from '@/shared/access/roles'

import { isAdminOrChiefSteward } from './chief-steward'

export const manageCats: Access = ({ req }) => isAdminOrChiefSteward(req)

export const readCats: Access = async ({ req }) => {
  if (await isAdminOrChiefSteward(req)) return true
  if (req.user?.collection !== 'users') return false

  const conditions: Where[] = []
  if (hasRole(req.user, 'exhibitor')) conditions.push({ owner: { equals: req.user.id } })
  const assignments = staffEventAssignments(req.user, 'event')
  if (assignments.length) {
    const { values } = await req.payload.findDistinct({
      collection: 'cat-event-entries',
      field: 'cat',
      where: { or: assignments },
      overrideAccess: true,
      req,
    })
    const catIds = values.flatMap(({ cat }) => (typeof cat === 'number' ? [cat] : []))
    if (catIds.length) conditions.push({ id: { in: catIds } })
  }
  return conditions.length ? { or: conditions } : false
}

export const readOwnedCatField: FieldAccess = async ({ req, id }) => {
  if (await isAdminOrChiefSteward(req)) return true
  if (req.user?.collection !== 'users' || !hasRole(req.user, 'exhibitor')) return false
  if (id == null) return true
  const { totalDocs } = await req.payload.count({
    collection: 'cats',
    where: { id: { equals: id }, owner: { equals: req.user.id } },
    overrideAccess: true,
    req,
  })
  return totalDocs > 0
}

export const readJudgingCatField: FieldAccess = async (args) => {
  if (await readOwnedCatField(args)) return true
  const { req, id } = args
  if (req.user?.collection !== 'users' || !hasRole(req.user, 'judge') || id == null) return false
  const { totalDocs } = await req.payload.count({
    collection: 'cat-event-entries',
    where: { cat: { equals: id }, 'event.judge': { equals: req.user.id } },
    overrideAccess: true,
    req,
  })
  return totalDocs > 0
}
