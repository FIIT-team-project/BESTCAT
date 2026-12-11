import type { Where } from 'payload'

import type { User } from '@/payload-types'

import { hasRole } from './roles'

export function staffEventAssignments(user: User, relationship?: 'event'): Where[] {
  const prefix = relationship ? `${relationship}.` : ''
  const assignments: Where[] = []
  if (hasRole(user, 'judge')) assignments.push({ [`${prefix}judge`]: { equals: user.id } })
  if (hasRole(user, 'steward')) assignments.push({ [`${prefix}steward`]: { equals: user.id } })
  return assignments
}

export function staffEventVisibility(user: User): Where[] {
  const assignments = staffEventAssignments(user)
  if (hasRole(user, 'chief-steward')) {
    assignments.push({ 'show.chief_steward': { equals: user.id } })
  }
  return assignments
}
