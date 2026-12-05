import 'server-only'

import type { Payload } from 'payload'

import type { User } from '@/payload-types'
import { isExhibitor } from '@/shared/access/exhibitor'
import { getUser } from '@/shared/auth/get-user'
import { findRoles } from '@/shared/data/roles'

import { findActiveShow } from '@/shared/data/find-active-show'
import { roleNavigationLinks } from './role-navigation-links'

export async function getLandingPath(payload: Payload, user: User) {
  const show = await findActiveShow(payload)
  const [primaryRole] = await findRoles(payload, user, show?.id)
  if (primaryRole) return roleNavigationLinks[primaryRole].href

  return (await isExhibitor(payload, user)) ? roleNavigationLinks.exhibitor.href : '/'
}

export async function getSignedInLandingPath() {
  const { payload, user } = await getUser()
  if (user) return getLandingPath(payload, user)
}
