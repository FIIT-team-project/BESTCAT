import { redirect } from 'next/navigation'

import { findActiveShow } from '@/shared/data/find-active-show'
import { findRoles } from '@/shared/data/roles'

import { isExhibitor } from './exhibitor'
import { requireUser } from './require-user'

export async function requireStaff() {
  const { payload, user } = await requireUser()

  const show = await findActiveShow(payload)
  const roles = await findRoles(payload, user, show?.id)
  const isChiefSteward = roles.includes('chief-steward')

  if (!show || !(roles.includes('judge') || roles.includes('steward') || isChiefSteward)) {
    redirect((await isExhibitor(payload, user)) ? '/exhibitor' : '/')
  }

  return { payload, user, show, isChiefSteward }
}
