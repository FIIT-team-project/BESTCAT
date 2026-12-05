import type { Payload } from 'payload'

import type { User } from '@/payload-types'
import { isExhibitor } from '@/shared/access/is-exhibitor'
import { findShowRoles } from '@/shared/data/show-roles'

import { findActiveShow } from '@/shared/data/find-active-show'
import { showRoleLinks } from './show-role-links'

export async function getShowLandingPath(payload: Payload, user: User) {
  const show = await findActiveShow(payload)
  const [primaryRole] = await findShowRoles(payload, user, show?.id)
  if (primaryRole) return showRoleLinks[primaryRole].href

  return (await isExhibitor(payload, user)) ? showRoleLinks.exhibitor.href : '/'
}
