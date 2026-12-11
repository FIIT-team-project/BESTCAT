import type { User } from '@/payload-types'

export type Role = NonNullable<User['roles']>[number]

export function hasRole(user: Pick<User, 'roles'>, role: Role) {
  return user.roles?.includes(role) ?? false
}

export function hasStaffRole(user: Pick<User, 'roles'>) {
  return hasRole(user, 'judge') || hasRole(user, 'steward') || hasRole(user, 'chief-steward')
}
