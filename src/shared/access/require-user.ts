import { redirect } from 'next/navigation'

import { getUser } from '@/shared/auth/get-user'

export async function requireUser() {
  const { payload, user } = await getUser()
  if (!user) redirect('/login')

  return { payload, user }
}
