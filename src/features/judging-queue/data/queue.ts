import 'server-only'

import { notFound } from 'next/navigation'
import type { Payload } from 'payload'

import type { Cat, CatEventEntry, Event, User } from '@/payload-types'
import { canAccessJudgingQueue, requireJudgingQueue } from '@/shared/access/judging-queue'

import { sendSms } from '../notifications/sms'

export class QueueEntryError extends Error {}

export type QueueEntry = Pick<CatEventEntry, 'id' | 'cat_status' | 'called_at'> & {
  cat: Pick<Cat, 'catalog_number' | 'breed' | 'sex'>
}

async function findEventEntries(
  payload: Payload,
  user: User,
  eventId: Event['id'],
  catalogNumber?: number,
): Promise<QueueEntry[]> {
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
    depth: 1,
    pagination: false,
    sort: 'queue_number',
    select: { cat: true, cat_status: true, called_at: true },
    populate: { cats: { catalog_number: true, breed: true, sex: true } },
  })

  return docs.map((entry) => {
    const { cat } = entry
    if (!cat || typeof cat === 'number') {
      throw new Error(`Cat unavailable for queue entry ${entry.id}.`)
    }
    return {
      id: entry.id,
      cat_status: entry.cat_status,
      called_at: entry.called_at,
      cat: { catalog_number: cat.catalog_number, breed: cat.breed, sex: cat.sex },
    }
  })
}

export async function getJudgingQueue(eventId: Event['id'], catalogNumber?: number) {
  const { payload, user, event, userIsJudge } = await requireJudgingQueue(eventId)
  if (!event.show || typeof event.show !== 'object') notFound()

  const [entries, allEntries] = await Promise.all([
    findEventEntries(payload, user, eventId, catalogNumber),
    catalogNumber
      ? payload.find({
          collection: 'cat-event-entries',
          user,
          overrideAccess: false,
          where: { event: { equals: eventId } },
          depth: 0,
          pagination: false,
          select: { cat_status: true },
        })
      : null,
  ])
  const counted = allEntries?.docs ?? entries
  const count = (...statuses: QueueEntry['cat_status'][]) =>
    counted.filter(({ cat_status }) => statuses.includes(cat_status)).length

  return {
    event: { name: event.name, event_type: event.event_type, showName: event.show.show_name },
    userIsJudge,
    entries,
    counts: {
      total: counted.length,
      called: count('called'),
      waiting: count('registered', 'waiting'),
      absent: count('absent'),
    },
  }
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
    select: { cat: true, event: true, cat_status: true },
    populate: {
      cats: { catalog_number: true, name: true, owner: true },
      events: { name: true, judge: true, steward: true },
      users: { phone_number: true },
    },
  })
  if (
    !entry?.cat ||
    typeof entry.cat !== 'object' ||
    !entry.event ||
    typeof entry.event !== 'object'
  ) {
    throw new QueueEntryError('Entry not found.')
  }
  if (!canAccessJudgingQueue(entry.event, user)) {
    throw new QueueEntryError('You are not allowed to change this entry.')
  }
  const cat = await payload.findByID({
    collection: 'cats',
    id: entry.cat.id,
    overrideAccess: true,
    depth: 1,
    select: { catalog_number: true, name: true, owner: true },
    populate: { users: { phone_number: true } },
  })
  return { id: entry.id, cat_status: entry.cat_status, cat, event: entry.event }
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

  await payload.update({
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

  await payload.update({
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

  await payload.update({
    collection: 'cat-event-entries',
    user,
    overrideAccess: false,
    id: entry.id,
    data: { cat_status: 'absent' },
  })
}
