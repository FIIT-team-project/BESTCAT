import { redirect } from 'next/navigation'

import { isExhibitor } from '@/shared/access/is-exhibitor'
import { requireUser } from '@/shared/access/require-user'

export async function requireExhibitor() {
  const { payload, user } = await requireUser()
  if (!(await isExhibitor(payload, user))) redirect('/')

  return { payload, user }
}
