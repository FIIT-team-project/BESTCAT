import 'server-only'

import type { Payload } from 'payload'

import type { Cat, CatEventEntry, Event, User } from '@/payload-types'
import { isEventRole } from '@/shared/access/is-event-role'

import { sendSms } from '../notifications/sms'

export class QueueEntryError extends Error {}

export type EntryWithCat = CatEventEntry & { cat: Cat }

export async function findEventEntries(
  payload: Payload,
  user: User,
  eventId: Event['id'],
  catalogNumber?: number,
): Promise<EntryWithCat[]> {
  const { docs } = await payload.find({
    collection: 'cat-event-entries',
    user,
    overrideAccess: false,
    where: {
      and: [
        { event: { equals: eventId } },
        ...(catalogNumber ? [{ 'cat.catalog_number': { equals: catalogNumber } }] : []),
      ],
    },
    depth: 2,
    limit: 0,
    sort: 'queue_number',
  })

  return docs.map((entry) => {
    const { cat } = entry
    if (!cat || typeof cat === 'number') {
      throw new Error(`Cat unavailable for queue entry ${entry.id}.`)
    }
    return { ...entry, cat }
  })
}

async function findQueueEntry(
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
  if (
    !entry?.cat ||
    typeof entry.cat !== 'object' ||
    !entry.event ||
    typeof entry.event !== 'object'
  ) {
    throw new QueueEntryError('Entry not found.')
  }
  if (!isEventRole(entry.event.judge, user) && !isEventRole(entry.event.steward, user)) {
    throw new QueueEntryError('You are not allowed to change this entry.')
  }
  return { ...entry, cat: entry.cat, event: entry.event }
}

const callableStatuses: CatEventEntry['cat_status'][] = ['registered', 'waiting', 'absent']

export async function callEntry(
  payload: Payload,
  user: User,
  eventId: Event['id'],
  entryId: CatEventEntry['id'],
) {
  const entry = await findQueueEntry(payload, user, eventId, entryId)
  if (!callableStatuses.includes(entry.cat_status)) {
    throw new QueueEntryError('Only waiting or absent cats can be called.')
  }

  const updated = await payload.update({
    collection: 'cat-event-entries',
    user,
    overrideAccess: false,
    id: entry.id,
    data: { cat_status: 'called', called_at: new Date().toISOString() },
  })

  const owner = entry.cat.owner
  if (typeof owner === 'object' && owner?.phone_number) {
    try {
      await sendSms(payload, {
        to: owner.phone_number,
        text: `BESTCAT: Please bring cat #${entry.cat.catalog_number} (${entry.cat.name}) to ${entry.event.name}.`,
      })
    } catch (error) {
      // The cat stays called even if the SMS fails; the steward can still call it out loud.
      payload.logger.error({ err: error, msg: 'Unable to send the call SMS.' })
    }
  }

  return updated
}

export async function revertEntry(
  payload: Payload,
  user: User,
  eventId: Event['id'],
  entryId: CatEventEntry['id'],
) {
  const entry = await findQueueEntry(payload, user, eventId, entryId)
  if (entry.cat_status !== 'called' && entry.cat_status !== 'absent') {
    throw new QueueEntryError('Only called or absent cats can be reverted.')
  }

  return payload.update({
    collection: 'cat-event-entries',
    user,
    overrideAccess: false,
    id: entry.id,
    data: { cat_status: 'waiting', called_at: null },
  })
}

export async function markEntryAbsent(
  payload: Payload,
  user: User,
  eventId: Event['id'],
  entryId: CatEventEntry['id'],
) {
  const entry = await findQueueEntry(payload, user, eventId, entryId)
  if (entry.cat_status !== 'called') {
    throw new QueueEntryError('Only called cats can be marked absent.')
  }

  return payload.update({
    collection: 'cat-event-entries',
    user,
    overrideAccess: false,
    id: entry.id,
    data: { cat_status: 'absent' },
  })
}
