'use server'

import config from '@payload-config'
import { login, logout } from '@payloadcms/next/auth'
import { cookies } from 'next/headers.js'
import { redirect } from 'next/navigation'
import {
  APIError,
  AuthenticationError,
  generatePayloadCookie,
  LockedAuth,
  UnverifiedEmail,
  ValidationError,
} from 'payload'

import type { User } from '@/payload-types'
import { getSession } from '@/shared/auth/get-session'
import { getPayloadClient } from '@/shared/data/get-payload-client'
import { getShowLandingPath } from '@/shared/navigation/get-show-landing-path'

export type AuthState = { error?: string; success?: boolean }

const getString = (data: FormData, name: string) => {
  const value = data.get(name)
  return typeof value === 'string' ? value : ''
}

export async function loginAction(_state: AuthState, data: FormData): Promise<AuthState> {
  const email = getString(data, 'email').trim()
  const password = getString(data, 'password')

  if (!email || !password.trim()) return { error: 'Enter your email and password.' }

  let user: User | undefined
  try {
    const result = await login({ collection: 'users', config, email, password })
    user = result.user
  } catch (error) {
    if (
      error instanceof AuthenticationError ||
      error instanceof LockedAuth ||
      error instanceof UnverifiedEmail
    ) {
      return { error: 'Unable to log in. Check your email and password and try again.' }
    }
    throw error
  }

  if (!user) throw new Error('Payload did not return a signed-in user.')
  redirect(await getShowLandingPath(await getPayloadClient(), user))
}

export async function forgotPasswordAction(_state: AuthState, data: FormData): Promise<AuthState> {
  const email = getString(data, 'email').trim()
  if (!email) return { error: 'Enter your email.' }

  const payload = await getPayloadClient()
  await payload.forgotPassword({
    collection: 'users',
    data: { email },
    overrideAccess: false,
  })

  // Payload deliberately returns the same result for unknown and throttled emails.
  return { success: true }
}

export async function resetPasswordAction(_state: AuthState, data: FormData): Promise<AuthState> {
  const token = getString(data, 'token')
  const password = getString(data, 'password')
  if (!token) return { error: 'This reset link is invalid. Request a new one.' }
  if (!password) return { error: 'Enter a new password.' }
  if (password !== getString(data, 'confirm-password')) {
    return { error: 'Passwords do not match.' }
  }

  const payload = await getPayloadClient()
  let tokenFromReset: string | undefined
  try {
    const result = await payload.resetPassword({
      collection: 'users',
      data: { token, password },
      overrideAccess: false,
    })

    tokenFromReset = result.token
  } catch (error) {
    if (error instanceof ValidationError) {
      return { error: error.data.errors[0]?.message || 'Enter a valid password.' }
    }
    if (error instanceof APIError && error.status === 403) {
      return { error: 'Unable to reset your password. This link may be invalid or expired.' }
    }
    throw error
  }

  if (!tokenFromReset) return { error: 'Password updated. Please log in with your new password.' }

  const cookie = generatePayloadCookie({
    collectionAuthConfig: payload.collections.users.config.auth,
    cookiePrefix: payload.config.cookiePrefix,
    returnCookieAsObject: true,
    token: tokenFromReset,
  })
  const sameSiteValues = { Lax: 'lax', None: 'none', Strict: 'strict' } as const
  const cookieStore = await cookies()
  cookieStore.set({
    ...cookie,
    value: tokenFromReset,
    expires: cookie.expires ? new Date(cookie.expires) : undefined,
    sameSite: cookie.sameSite ? sameSiteValues[cookie.sameSite] : undefined,
  })

  redirect('/login')
}

export async function logoutAction(_state: AuthState, _data: FormData): Promise<AuthState> {
  const { user } = await getSession()

  if (user) {
    const result = await logout({ config })
    if (!result.success) return { error: 'Unable to log out. Please try again.' }
  }

  redirect('/login')
}
