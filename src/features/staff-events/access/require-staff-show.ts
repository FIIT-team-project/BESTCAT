import { redirect } from 'next/navigation'

import { isExhibitor } from '@/shared/access/is-exhibitor'
import { requireUser } from '@/shared/access/require-user'
import { findActiveShow } from '@/shared/data/find-active-show'
import { findShowRoles } from '@/shared/data/show-roles'

export async function requireStaffShow() {
  const { payload, user } = await requireUser()

  const show = await findActiveShow(payload)
  const roles = await findShowRoles(payload, user, show?.id)
  const isChiefSteward = roles.includes('chief-steward')

  if (!show || !(roles.includes('judge') || roles.includes('steward') || isChiefSteward)) {
    redirect((await isExhibitor(payload, user)) ? '/exhibitor' : '/')
  }

  return { payload, user, show, isChiefSteward }
}
