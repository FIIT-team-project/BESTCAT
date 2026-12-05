import type { TypedUser } from 'payload'

export function isEventRole(
  assignment: number | { id: number } | null | undefined,
  user: TypedUser,
) {
  const id = typeof assignment === 'number' ? assignment : assignment?.id
  return user.collection === 'users' && id === user.id
}
