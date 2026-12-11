import type { Access, FieldAccess } from 'payload'

import { staffEventVisibility } from '@/shared/access/event-assignments'
import { isAdmin } from '@/shared/access/is-admin'

import { findOwnedEventIds } from './events'

export const readUsers: Access = async ({ req }) => {
  if (isAdmin({ req })) return true
  if (req.user?.collection !== 'users') return false
  const assignments = staffEventVisibility(req.user)
  const { docs } = assignments.length
    ? await req.payload.find({
        collection: 'events',
        where: { or: assignments },
        select: { judge: true, steward: true },
        depth: 0,
        pagination: false,
        overrideAccess: true,
        req,
      })
    : { docs: [] }
  const eventIds = await findOwnedEventIds(req, req.user)
  const ownedEvents = eventIds.length
    ? await req.payload.find({
        collection: 'events',
        where: { id: { in: eventIds } },
        select: { judge: true },
        depth: 0,
        pagination: false,
        overrideAccess: true,
        req,
      })
    : { docs: [] }
  const ids = [
    ...docs.flatMap(({ judge, steward }) => [judge, steward]),
    ...ownedEvents.docs.map(({ judge }) => judge),
  ].filter((id): id is number => typeof id === 'number')
  return { id: { in: [req.user.id, ...ids] } }
}

export const readPrivateUserField: FieldAccess = ({ req, id }) =>
  isAdmin({ req }) || (req.user?.collection === 'users' && String(req.user.id) === String(id))
