import type { Event } from '@/payload-types'

export function groupEntriesByEvent<Entry extends { event: Pick<Event, 'id' | 'event_date'> }>(
  entries: readonly Entry[],
  dateOrder: 'asc' | 'desc',
) {
  const groups = new Map<number, { event: Entry['event']; entries: Entry[] }>()
  for (const entry of entries) {
    const group = groups.get(entry.event.id)
    if (group) group.entries.push(entry)
    else groups.set(entry.event.id, { event: entry.event, entries: [entry] })
  }

  const direction = dateOrder === 'asc' ? 1 : -1
  return [...groups.values()].sort((a, b) => {
    const dateDifference = Date.parse(a.event.event_date) - Date.parse(b.event.event_date)
    return dateDifference * direction || a.event.id - b.event.id
  })
}
