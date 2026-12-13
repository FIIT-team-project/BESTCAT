import type { CatEventEntry, Event } from '@/payload-types'

type CatStatus = CatEventEntry['cat_status']

const catStatuses = {
  registered: { label: 'Registered', description: 'Your cat was accepted' },
  waiting: { label: 'Waiting', description: 'Wait until you are called' },
  called: { label: 'Called', description: 'Bring your cat to the judge' },
  exhibited: { label: 'Exhibited', description: 'Wait for the rating' },
  rated: { label: 'Rated', description: 'Your cat received a rating' },
  absent: { label: 'Absent', description: 'Your cat did not come when called' },
} satisfies Record<CatStatus, { label: string; description: string }>

export const catStatusSteps = [
  'registered',
  'waiting',
  'called',
  'exhibited',
  'rated',
] as const satisfies readonly CatStatus[]

export const getCatStatus = (status: CatStatus) => catStatuses[status]

export const eventTypeLabels: Record<Event['event_type'], string> = {
  table: 'Table judging',
  ring: 'Ring',
  bis: 'Best in Show',
}

const timeFormat = new Intl.DateTimeFormat('sk-SK', {
  hour: '2-digit',
  minute: '2-digit',
  timeZone: 'Europe/Bratislava',
})

export const formatTime = (value: string) => timeFormat.format(new Date(value))

const dateFormatter = new Intl.DateTimeFormat('en', { dateStyle: 'medium', timeZone: 'UTC' })

export const formatScheduleDate = (date: string) => dateFormatter.format(new Date(date))
