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
import {
  Field,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
} from '@/shared/components/ui/field'
import { Input } from '@/shared/components/ui/input'

import { forgotPasswordAction } from '../actions'

export function ForgotPasswordForm() {
  const [{ error, success }, formAction, pending] = useActionState(forgotPasswordAction, {})

  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <h1>Forgot password</h1>
        </CardTitle>
        <CardDescription>In case you need to reset your password.</CardDescription>
      </CardHeader>
      <CardContent>
        {success ? (
          <FieldDescription role="status">
            A password reset link has been sent to your email.
          </FieldDescription>
        ) : (
          <form action={formAction}>
            <FieldGroup>
              <Field>
                <FieldLabel htmlFor="email">Email</FieldLabel>
                <Input id="email" name="email" type="email" autoComplete="email" required />
              </Field>
              <FieldError>{error}</FieldError>
              <Field>
                <Button type="submit" disabled={pending}>
                  {pending ? 'Please wait…' : 'Send reset email'}
                </Button>
              </Field>
            </FieldGroup>
          </form>
        )}
      </CardContent>
      <CardFooter>
        <Link href="/login" className="text-sm underline-offset-4 hover:underline">
          Back to login
        </Link>
      </CardFooter>
    </Card>
  )
}
