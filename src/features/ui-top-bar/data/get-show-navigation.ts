import 'server-only'

import type { User } from '@/payload-types'
import { hasRole, hasStaffRole } from '@/shared/access/roles'
import { getUser } from '@/shared/auth/get-user'
import { findActiveShow } from '@/shared/data/find-active-show'

import { roleNavigationLinks } from '@/shared/navigation/role-navigation-links'

export function getShowNavigation(user: User | null) {
  const links: { href: string; label: string; sectionHref?: string }[] = []

  if (user) {
    if (hasRole(user, 'exhibitor')) links.push(roleNavigationLinks.exhibitor)
    if (hasStaffRole(user)) links.push(roleNavigationLinks.staff)
  }

  links.push({ href: '/calling-board', label: 'Show', sectionHref: '/schedule' })
  return { links, name: user?.name?.trim() || user?.email }
}

export async function getTopBar() {
  const { payload, user } = await getUser()
  const show = await findActiveShow(payload)
  const { links, name } = getShowNavigation(user)
  return { links, name, activeShowName: show?.show_name }
}
