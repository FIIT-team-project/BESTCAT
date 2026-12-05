'use client'

import Link from 'next/link'
import { useActionState } from 'react'

import { Button } from '@/shared/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/shared/components/ui/card'
import { Field, FieldError, FieldGroup, FieldLabel } from '@/shared/components/ui/field'
import { Input } from '@/shared/components/ui/input'

import { resetPasswordAction } from '../actions'

export function ResetPasswordForm({ token }: { token?: string }) {
  const [{ error }, formAction, pending] = useActionState(resetPasswordAction, {})

  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <h1>Reset password</h1>
        </CardTitle>
        <CardDescription>Enter and confirm your new password.</CardDescription>
      </CardHeader>
      <CardContent>
        <form action={formAction}>
          <FieldGroup>
            <input type="hidden" name="token" value={token} />
            <Field>
              <FieldLabel htmlFor="password">New password</FieldLabel>
              <Input
                id="password"
                name="password"
                type="password"
                autoComplete="new-password"
                required
              />
            </Field>
            <Field>
              <FieldLabel htmlFor="confirm-password">Confirm password</FieldLabel>
              <Input
                id="confirm-password"
                name="confirm-password"
                type="password"
                autoComplete="new-password"
                required
              />
            </Field>
            <FieldError>{error}</FieldError>
            <Field>
              <Button type="submit" disabled={pending}>
                {pending ? 'Please wait…' : 'Reset password'}
              </Button>
            </Field>
          </FieldGroup>
        </form>
      </CardContent>
      <CardFooter>
        <Link href="/login" className="text-sm underline-offset-4 hover:underline">
          Back to login
        </Link>
      </CardFooter>
    </Card>
  )
}
