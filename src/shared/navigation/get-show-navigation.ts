import type { Payload } from 'payload'

import type { Show, User } from '@/payload-types'
import { isExhibitor } from '@/shared/access/is-exhibitor'
import { findShowRoles } from '@/shared/data/show-roles'

import { showRoleLinks } from './show-role-links'

export async function getShowNavigation(payload: Payload, user: User | null, showId?: Show['id']) {
  const links: { href: string; label: string; sectionHref?: string }[] = []

  if (user) {
    const [roles, exhibitor] = await Promise.all([
      findShowRoles(payload, user, showId),
      isExhibitor(payload, user),
    ])
    const roleLinks = new Set(roles.map((role) => showRoleLinks[role]))
    if (exhibitor && !roleLinks.has(showRoleLinks.exhibitor)) links.push(showRoleLinks.exhibitor)
    links.push(...roleLinks)
  }

  links.push({ href: '/live-calling', label: 'Show', sectionHref: '/schedule' })
  return { links, name: user?.name?.trim() || user?.email }
}
