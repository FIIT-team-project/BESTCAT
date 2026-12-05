import type { ExhibitorEntry } from '../data/exhibitor-entries'

type EventGroup = { event: ExhibitorEntry['event']; entries: ExhibitorEntry[] }

export function groupEntriesByEvent(
  entries: readonly ExhibitorEntry[],
  dateOrder: 'asc' | 'desc',
): EventGroup[] {
  const groups = new Map<number, EventGroup>()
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

const dateFormatter = new Intl.DateTimeFormat('en', { dateStyle: 'medium', timeZone: 'UTC' })

export const formatScheduleDate = (date: string) => dateFormatter.format(new Date(date))
