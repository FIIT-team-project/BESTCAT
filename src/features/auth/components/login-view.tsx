import { redirect } from 'next/navigation'

import { getSignedInLandingPath } from '@/shared/navigation/get-landing-path'

import { LoginForm } from './login-form'

export async function LoginView() {
  const destination = await getSignedInLandingPath()
  if (destination) redirect(destination)

  return <LoginForm />
}
