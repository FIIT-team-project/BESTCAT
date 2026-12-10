import type { Event, User } from '@/payload-types'

export function isSteward({ steward }: Pick<Event, 'steward'>, user: User) {
  const stewardId = typeof steward === 'number' ? steward : steward?.id
  return stewardId === user.id
}
