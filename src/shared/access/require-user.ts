import { redirect } from 'next/navigation'

import { getSession } from '@/shared/auth/get-session'

export async function requireUser() {
  const { payload, user } = await getSession()
  if (!user) redirect('/login')

  return { payload, user }
}
