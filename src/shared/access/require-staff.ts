import { redirect } from 'next/navigation'

import { getLandingPath } from '@/shared/navigation/get-landing-path'

import { requireUser } from './require-user'
import { hasStaffRole } from './roles'

export async function requireStaff() {
  const { payload, user } = await requireUser()

  if (!hasStaffRole(user)) redirect(getLandingPath(user))

  return { payload, user }
}
