import 'server-only'

import { redirect } from 'next/navigation'

import { requireUser } from './require-user'
import { hasRole } from './roles'

export async function requireExhibitor() {
  const { payload, user } = await requireUser()
  if (!hasRole(user, 'exhibitor')) redirect('/')

  return { payload, user }
}
