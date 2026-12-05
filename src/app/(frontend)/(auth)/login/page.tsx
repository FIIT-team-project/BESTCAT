import type { Metadata } from 'next'
import { redirect } from 'next/navigation'

import { LoginForm } from '@/features/auth/components/login-form'
import { getSession } from '@/shared/auth/get-session'
import { getShowLandingPath } from '@/shared/navigation/get-show-landing-path'

export const metadata: Metadata = { title: 'Log in' }

export default async function LoginPage() {
  const { payload, user } = await getSession()
  if (user) redirect(await getShowLandingPath(payload, user))

  return <LoginForm />
}
