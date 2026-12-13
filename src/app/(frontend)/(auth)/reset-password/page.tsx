import type { Metadata } from 'next'

import { ResetPasswordView } from '@/features/auth/components/reset-password-view'

export const metadata: Metadata = { title: 'Reset password' }

export default async function ResetPasswordPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string | string[] }>
}) {
  const { token } = await searchParams
  return <ResetPasswordView token={typeof token === 'string' ? token : undefined} />
}
