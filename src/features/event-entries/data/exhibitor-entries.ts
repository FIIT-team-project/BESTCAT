import 'server-only'

import type { Payload } from 'payload'

import type { Cat, CatEventEntry, Event, Show, User } from '@/payload-types'

export type ExhibitorEntry = CatEventEntry & {
  cat: Cat
  event: Event & { show: Show }
}

const isPopulated = (entry: CatEventEntry): entry is ExhibitorEntry =>
  entry.cat !== null &&
  typeof entry.cat === 'object' &&
  entry.event !== null &&
  typeof entry.event === 'object' &&
  entry.event.show !== null &&
  typeof entry.event.show === 'object'

export async function findExhibitorEntries(
  payload: Payload,
  user: User,
): Promise<ExhibitorEntry[]> {
  const { docs } = await payload.find({
    collection: 'cat-event-entries',
    user,
    overrideAccess: false,
    where: { 'cat.owner': { equals: user.id }, 'event.show.is_active': { equals: true } },
    depth: 2,
    limit: 0,
    sort: ['event.event_date', 'queue_number'],
  })

  return docs.filter(isPopulated)
}

export async function findExhibitorEntry(
  payload: Payload,
  user: User,
  entryId: CatEventEntry['id'],
): Promise<ExhibitorEntry | null> {
  const {
    docs: [entry],
  } = await payload.find({
    collection: 'cat-event-entries',
    user,
    overrideAccess: false,
    where: { id: { equals: entryId }, 'cat.owner': { equals: user.id } },
    depth: 2,
    limit: 1,
  })

  return entry && isPopulated(entry) ? entry : null
}
