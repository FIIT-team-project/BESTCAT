import 'server-only'

import type { Payload } from 'payload'

import type { Show, User } from '@/payload-types'
import { isExhibitor } from '@/shared/access/exhibitor'
import { getUser } from '@/shared/auth/get-user'
import { findActiveShow } from '@/shared/data/find-active-show'
import { findRoles } from '@/shared/data/roles'

import { roleNavigationLinks } from '@/shared/navigation/role-navigation-links'

export async function getShowNavigation(payload: Payload, user: User | null, showId?: Show['id']) {
  const links: { href: string; label: string; sectionHref?: string }[] = []

  if (user) {
    const [roles, exhibitor] = await Promise.all([
      findRoles(payload, user, showId),
      isExhibitor(payload, user),
    ])
    const roleLinks = roles.map((role) => roleNavigationLinks[role])
    if (exhibitor && !roleLinks.some((link) => link.href === roleNavigationLinks.exhibitor.href)) {
      links.push(roleNavigationLinks.exhibitor)
    }
    for (const link of roleLinks) {
      if (!links.some((existing) => existing.href === link.href)) links.push(link)
    }
  }

  links.push({ href: '/calling-board', label: 'Show', sectionHref: '/schedule' })
  return { links, name: user?.name?.trim() || user?.email }
}

export async function getTopBar() {
  const { payload, user } = await getUser()
  const show = await findActiveShow(payload)
  const { links, name } = await getShowNavigation(payload, user, show?.id)
  return { links, name, activeShowName: show?.show_name }
}
