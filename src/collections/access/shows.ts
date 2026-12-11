import type { Access, FieldAccess, Where } from 'payload'

import { isAdmin } from '@/shared/access/is-admin'
import { hasRole } from '@/shared/access/roles'

import { readableEventAssignments } from './events'

export const readShow: Access = async ({ req }) => {
  if (isAdmin({ req })) return true
  if (req.user?.collection !== 'users') return false
  const conditions: Where[] = []
  if (hasRole(req.user, 'chief-steward')) {
    conditions.push({ chief_steward: { equals: req.user.id } })
  }
  const assignments = await readableEventAssignments(req, req.user)
  if (assignments.length) {
    const { values } = await req.payload.findDistinct({
      collection: 'events',
      field: 'show',
      where: { or: assignments },
      overrideAccess: true,
      req,
    })
    const ids = values.flatMap(({ show }) => (typeof show === 'number' ? [show] : []))
    if (ids.length) conditions.push({ id: { in: ids } })
  }
  return conditions.length ? { or: conditions } : false
}

export const updateShow: Access = ({ req, data }) => {
  if (isAdmin({ req })) return true
  if (req.user?.collection !== 'users' || !hasRole(req.user, 'chief-steward')) return false
  if (data && (Object.hasOwn(data, 'chief_steward') || Object.hasOwn(data, 'is_active')))
    return false
  return { chief_steward: { equals: req.user.id } }
}

export const readShowManagementField: FieldAccess = async ({ req, id }) => {
  if (isAdmin({ req })) return true
  if (req.user?.collection !== 'users' || !hasRole(req.user, 'chief-steward')) return false
  if (id == null) return true
  const { totalDocs } = await req.payload.count({
    collection: 'shows',
    where: { id: { equals: id }, chief_steward: { equals: req.user.id } },
    overrideAccess: true,
    req,
  })
  return totalDocs > 0
}
