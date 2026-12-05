import 'server-only'

import type { Payload } from 'payload'

import type { CatEventEntry, Event, User } from '@/payload-types'
import { isEventRole } from '@/shared/access/is-event-role'

export class JudgingEntryError extends Error {}

type RatingInput = Pick<CatEventEntry, 'title' | 'score' | 'place'>

export async function findEntryForJudge(
  payload: Payload,
  user: User,
  eventId: Event['id'],
  entryId: CatEventEntry['id'],
) {
  const {
    docs: [entry],
  } = await payload.find({
    collection: 'cat-event-entries',
    user,
    overrideAccess: false,
    where: { id: { equals: entryId }, event: { equals: eventId } },
    depth: 2,
    limit: 1,
  })
  if (!entry) return null
  const { cat, event } = entry
  if (!cat || typeof cat === 'number' || !event || typeof event === 'number') return null
  if (!isEventRole(event.judge, user)) return null
  return { ...entry, cat, event }
}

export async function rateEntry(
  payload: Payload,
  user: User,
  eventId: Event['id'],
  entryId: CatEventEntry['id'],
  rating: RatingInput,
) {
  const entry = await findEntryForJudge(payload, user, eventId, entryId)
  if (!entry) throw new JudgingEntryError('Entry not found.')
  if (!['called', 'exhibited', 'rated'].includes(entry.cat_status)) {
    throw new JudgingEntryError('Only called cats can be rated.')
  }

  return payload.update({
    collection: 'cat-event-entries',
    user,
    overrideAccess: false,
    id: entry.id,
    data: { ...rating, cat_status: 'rated' },
  })
}
