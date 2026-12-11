import 'server-only'

import type { Payload } from 'payload'

import type { Cat, CatEventEntry, Event, User } from '@/payload-types'
import { isJudge } from '@/shared/access/judge'
import { hasRole } from '@/shared/access/roles'
import { requireUser } from '@/shared/access/require-user'

export class JudgingEntryError extends Error {}

type RatingInput = Pick<CatEventEntry, 'title' | 'score' | 'place'>

export type JudgingEntry = {
  event: Pick<Event, 'id' | 'name'>
  cat: Pick<Cat, 'catalog_number' | 'breed' | 'birthday' | 'sex' | 'show_class'>
  status: CatEventEntry['cat_status']
  rating: Pick<CatEventEntry, 'id'> & RatingInput
}

async function findEntryForJudge(
  payload: Payload,
  user: User,
  eventId: Event['id'],
  entryId: CatEventEntry['id'],
) {
  if (!hasRole(user, 'judge')) return null

  const {
    docs: [entry],
  } = await payload.find({
    collection: 'cat-event-entries',
    user,
    overrideAccess: false,
    where: { id: { equals: entryId }, event: { equals: eventId } },
    depth: 1,
    limit: 1,
    select: { cat: true, event: true, cat_status: true, title: true, score: true, place: true },
    populate: {
      cats: { catalog_number: true, breed: true, birthday: true, sex: true, show_class: true },
      events: { name: true, judge: true },
    },
  })
  if (!entry) return null
  const { cat, event } = entry
  if (!cat || typeof cat === 'number' || !event || typeof event === 'number') return null
  if (!isJudge(event, user)) return null
  return { entry, cat, event }
}

export async function getJudgingEntry(
  eventId: Event['id'],
  entryId: CatEventEntry['id'],
): Promise<JudgingEntry | null> {
  const { payload, user } = await requireUser()
  const result = await findEntryForJudge(payload, user, eventId, entryId)
  if (!result) return null

  const { entry, cat, event } = result
  return {
    event: { id: event.id, name: event.name },
    cat: {
      catalog_number: cat.catalog_number,
      breed: cat.breed,
      birthday: cat.birthday,
      sex: cat.sex,
      show_class: cat.show_class,
    },
    status: entry.cat_status,
    rating: { id: entry.id, title: entry.title, score: entry.score, place: entry.place },
  }
}

export async function rateEntry(
  payload: Payload,
  user: User,
  eventId: Event['id'],
  entryId: CatEventEntry['id'],
  rating: RatingInput,
) {
  const result = await findEntryForJudge(payload, user, eventId, entryId)
  if (!result) throw new JudgingEntryError('Entry not found.')
  const { entry } = result
  if (!['called', 'exhibited', 'rated'].includes(entry.cat_status)) {
    throw new JudgingEntryError('Only called cats can be rated.')
  }

  await payload.update({
    collection: 'cat-event-entries',
    user,
    overrideAccess: false,
    id: entry.id,
    data: { ...rating, cat_status: 'rated' },
  })
}
