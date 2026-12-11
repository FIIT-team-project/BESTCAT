import 'server-only'

import type { Cat, CatEventEntriesSelect, CatEventEntry, Event } from '@/payload-types'
import { requireExhibitor } from '@/shared/access/exhibitor'
import { requireUser } from '@/shared/access/require-user'
import { hasRole } from '@/shared/access/roles'
import { findActiveShow } from '@/shared/data/find-active-show'

const listFields = {
  cat: true,
  event: true,
  cat_status: true,
} satisfies CatEventEntriesSelect<true>

async function findActiveEntries<Select extends CatEventEntriesSelect<true>>(
  select: Select,
  view: 'queue' | 'results',
) {
  const { payload, user } = await requireExhibitor()
  const show = await findActiveShow(payload)
  if (!show) return []

  const { docs } = await payload.find({
    collection: 'cat-event-entries',
    user,
    overrideAccess: false,
    where: { 'cat.owner': { equals: user.id }, 'event.show': { equals: show.id } },
    depth: 1,
    pagination: false,
    sort: ['event.event_date', 'queue_number'],
    select,
    populate: {
      cats: { catalog_number: true, name: true, ...(view === 'queue' && { breed: true }) },
      events: {
        name: true,
        event_date: true,
        status: true,
        ...(view === 'queue' && { event_time: true }),
      },
    },
  })

  return docs
}

function populatedEntry<Entry extends Pick<CatEventEntry, 'cat' | 'event'>>(entry: Entry) {
  const { cat, event } = entry
  if (!cat || typeof cat === 'number' || !event || typeof event === 'number') return []
  return [{ entry, cat, event }]
}

type ActiveEntry = { entry: Pick<CatEventEntry, 'id' | 'cat_status'>; cat: Cat; event: Event }

function entrySummary({ entry, cat, event }: ActiveEntry) {
  return {
    id: entry.id,
    cat_status: entry.cat_status,
    cat: { catalog_number: cat.catalog_number, name: cat.name },
    event: { id: event.id, name: event.name, event_date: event.event_date },
  }
}

function queueSummary(row: ActiveEntry) {
  const summary = entrySummary(row)
  return {
    ...summary,
    cat: { ...summary.cat, breed: row.cat.breed },
    event: { ...summary.event, event_time: row.event.event_time },
  }
}

export async function getUpcomingEntries() {
  const entries = await findActiveEntries(listFields, 'queue')
  return entries
    .flatMap(populatedEntry)
    .filter(({ event }) => event.status === 'planned')
    .map(queueSummary)
}

export async function getOngoingEntries() {
  const entries = await findActiveEntries(
    { ...listFields, called_at: true, queue_number: true },
    'queue',
  )
  return entries
    .flatMap(populatedEntry)
    .filter(
      ({ event, entry }) =>
        event.status === 'ongoing' &&
        ['called', 'registered', 'waiting'].includes(entry.cat_status),
    )
    .map((row) => ({
      ...queueSummary(row),
      called_at: row.entry.called_at,
      queue_number: row.entry.queue_number,
    }))
}

export async function getEntryResults() {
  const entries = await findActiveEntries(
    { ...listFields, title: true, score: true, place: true },
    'results',
  )
  return entries
    .flatMap(populatedEntry)
    .filter(
      ({ event, entry }) =>
        event.status === 'finished' || (event.status === 'ongoing' && entry.cat_status === 'rated'),
    )
    .map((row) => ({
      ...entrySummary(row),
      title: row.entry.title,
      score: row.entry.score,
      place: row.entry.place,
    }))
}

export async function getExhibitorEntry(entryId: CatEventEntry['id']) {
  const { payload, user } = await requireUser()
  if (!hasRole(user, 'exhibitor')) return null
  const {
    docs: [entry],
  } = await payload.find({
    collection: 'cat-event-entries',
    user,
    overrideAccess: false,
    where: { id: { equals: entryId }, 'cat.owner': { equals: user.id } },
    depth: 2,
    limit: 1,
    select: {
      cat: true,
      event: true,
      cat_status: true,
      called_at: true,
      queue_number: true,
      title: true,
      score: true,
      place: true,
    },
    populate: {
      cats: { catalog_number: true, name: true, breed: true, color: true, sex: true },
      events: { name: true, event_type: true, judge: true },
      users: { name: true },
    },
  })
  if (!entry) return null
  const { cat, event } = entry
  if (!cat || typeof cat === 'number' || !event || typeof event === 'number') return null

  return {
    cat: {
      catalog_number: cat.catalog_number,
      name: cat.name,
      breed: cat.breed,
      color: cat.color,
      sex: cat.sex,
    },
    event: {
      name: event.name,
      event_type: event.event_type,
      judgeName: typeof event.judge === 'object' ? event.judge?.name : undefined,
    },
    cat_status: entry.cat_status,
    called_at: entry.called_at,
    queue_number: entry.queue_number,
    title: entry.title,
    score: entry.score,
    place: entry.place,
  }
}
