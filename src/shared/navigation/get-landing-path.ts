import 'server-only'

import type { User } from '@/payload-types'
import { hasRole, hasStaffRole } from '@/shared/access/roles'
import { getUser } from '@/shared/auth/get-user'

import { roleNavigationLinks } from './role-navigation-links'

export function getLandingPath(user: User) {
  if (hasRole(user, 'exhibitor')) return roleNavigationLinks.exhibitor.href
  if (hasStaffRole(user)) return roleNavigationLinks.staff.href
  return '/'
}

export async function getSignedInLandingPath() {
  const { user } = await getUser()
  if (user) return getLandingPath(user)
}
