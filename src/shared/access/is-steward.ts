import type { Event, User } from '@/payload-types'

import { hasRole } from './roles'

export function isSteward({ steward }: Pick<Event, 'steward'>, user: User) {
  const stewardId = typeof steward === 'number' ? steward : steward?.id
  return hasRole(user, 'steward') && stewardId === user.id
}
