import type { Access, AccessResult } from 'payload'

import { isAdmin } from '@/shared/access/is-admin'

export const readEvent: Access = async ({ req }): Promise<AccessResult> => {
  if (isAdmin({ req })) return true
  const { user } = req
  if (user?.collection !== 'users') return false

  // Resolve the owner's event IDs without applying entry or event access recursively.
  const { values } = await req.payload.findDistinct({
    collection: 'cat-event-entries',
    field: 'event',
    where: { 'cat.owner': { equals: user.id } },
    overrideAccess: true,
    req,
  })
  const ownedEventIds = values.flatMap(({ event }) => (typeof event === 'number' ? [event] : []))

  return {
    or: [
      { judge: { equals: user.id } },
      { steward: { equals: user.id } },
      { 'show.chief_steward': { equals: user.id } },
      ...(ownedEventIds.length ? [{ id: { in: ownedEventIds } }] : []),
    ],
  }
}
