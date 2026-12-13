'use client'

import { useActionState, type RefObject } from 'react'

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/shared/components/ui/alert-dialog'
import { FieldError } from '@/shared/components/ui/field'

import { logoutAction } from '../actions'

type LogoutDialogProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  finalFocus: RefObject<HTMLButtonElement | null>
}

export function LogoutDialog({ open, onOpenChange, finalFocus }: LogoutDialogProps) {
  const [{ error }, formAction, pending] = useActionState(logoutAction, {})

  return (
    <AlertDialog
      open={open}
      onOpenChange={(open, eventDetails) => {
        if (!open && pending) {
          eventDetails.cancel()
          return
        }
        onOpenChange(open)
      }}
    >
      <AlertDialogContent finalFocus={finalFocus}>
        <AlertDialogHeader>
          <AlertDialogTitle>Log out</AlertDialogTitle>
          <AlertDialogDescription>Are you sure you want to log out?</AlertDialogDescription>
        </AlertDialogHeader>
        <FieldError>{error}</FieldError>
        <form action={formAction}>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={pending}>Cancel</AlertDialogCancel>
            <AlertDialogAction type="submit" disabled={pending}>
              {pending ? 'Logging out…' : 'Log out'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </form>
      </AlertDialogContent>
    </AlertDialog>
  )
}
