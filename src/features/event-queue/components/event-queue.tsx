import Link from 'next/link'
import { notFound } from 'next/navigation'

import { Button, buttonVariants } from '@/shared/components/ui/button'
import { Input } from '@/shared/components/ui/input'
import { eventTypeLabels, formatTime } from '@/features/event-entries/presentation/cat-status'

import { requireQueueEvent } from '../access/require-queue-event'
import { absentAction, callAction, revertAction } from '../actions'
import { findEventEntries, type EntryWithCat } from '../data/queue'

type Section = {
  title: string
  entries: EntryWithCat[]
}

function EntryActions({
  entry,
  eventId,
  isJudge,
}: {
  entry: EntryWithCat
  eventId: number
  isJudge: boolean
}) {
  const hidden = (
    <>
      <input type="hidden" name="entryId" value={entry.id} />
      <input type="hidden" name="eventId" value={eventId} />
    </>
  )
  const details = isJudge && (
    <Link
      href={`/staff/events/${eventId}/judge/${entry.id}`}
      className={buttonVariants({ size: 'sm' })}
    >
      Details
    </Link>
  )

  switch (entry.cat_status) {
    case 'called':
      return (
        <div className="flex gap-1">
          <form action={revertAction}>
            {hidden}
            <Button type="submit" size="sm" variant="outline">
              Revert
            </Button>
          </form>
          <form action={absentAction}>
            {hidden}
            <Button type="submit" size="sm" variant="outline">
              Absent
            </Button>
          </form>
          {details}
        </div>
      )
    case 'registered':
    case 'waiting':
    case 'absent':
      return (
        <form action={callAction}>
          {hidden}
          <Button type="submit" size="sm">
            Call
          </Button>
        </form>
      )
    default:
      return details || null
  }
}

export async function EventQueue({ eventId, q }: { eventId: number; q?: string }) {
  const { payload, user, event, userIsJudge } = await requireQueueEvent(eventId)
  if (!event.show || typeof event.show !== 'object') notFound()

  const catalogNumber = q && /^\d+$/.test(q.trim()) ? Number(q.trim()) : undefined
  const [entries, allEntries] = await Promise.all([
    findEventEntries(payload, user, eventId, catalogNumber),
    catalogNumber ? findEventEntries(payload, user, eventId) : null,
  ])
  const counted = allEntries ?? entries
  const count = (...statuses: EntryWithCat['cat_status'][]) =>
    counted.filter((entry) => statuses.includes(entry.cat_status)).length

  const byStatus = (...statuses: EntryWithCat['cat_status'][]) =>
    entries.filter((entry) => statuses.includes(entry.cat_status))

  const sections: Section[] = [
    { title: 'Called', entries: byStatus('called') },
    { title: 'Waiting', entries: byStatus('registered', 'waiting') },
    { title: 'Absent', entries: byStatus('absent') },
    { title: 'Done', entries: byStatus('exhibited', 'rated') },
  ]

  const stats = [
    { label: 'Total', value: counted.length },
    { label: 'Called', value: count('called') },
    { label: 'Waiting', value: count('registered', 'waiting') },
    { label: 'Absent', value: count('absent') },
  ]

  return (
    <>
      <header className="text-center">
        <h1 className="text-2xl font-semibold">{event.name}</h1>
        <p className="text-sm text-muted-foreground">
          {eventTypeLabels[event.event_type]} · {event.show.show_name}
        </p>
      </header>

      <dl className="grid grid-cols-4 gap-2 text-center">
        {stats.map((stat) => (
          <div key={stat.label} className="rounded-lg bg-muted p-2">
            <dd className="text-xl font-semibold">{stat.value}</dd>
            <dt className="text-xs text-muted-foreground">{stat.label}</dt>
          </div>
        ))}
      </dl>

      <form role="search" className="flex gap-2">
        <Input
          name="q"
          type="search"
          inputMode="numeric"
          placeholder="Search cat by number…"
          defaultValue={q}
          aria-label="Search cat by catalog number"
        />
        <Button type="submit" variant="outline">
          Search
        </Button>
      </form>

      {sections
        .filter((section) => section.entries.length > 0)
        .map((section) => (
          <section key={section.title} aria-labelledby={`section-${section.title}`}>
            <h2 id={`section-${section.title}`} className="mb-2 text-lg font-semibold">
              {section.title} ({section.entries.length})
            </h2>
            <ul className="flex flex-col gap-2">
              {section.entries.map((entry) => (
                <li
                  key={entry.id}
                  className="flex items-center justify-between gap-2 rounded-lg bg-muted/60 p-3"
                >
                  <div className="min-w-0">
                    <p className="font-semibold">#{entry.cat.catalog_number}</p>
                    <p className="truncate text-xs text-muted-foreground">
                      {entry.cat.breed} · {entry.cat.sex}
                      {entry.called_at && entry.cat_status !== 'rated' && (
                        <> · {formatTime(entry.called_at)}</>
                      )}
                      {section.title === 'Done' && (
                        <> · {entry.cat_status === 'rated' ? 'Rated' : 'Exhibited'}</>
                      )}
                    </p>
                  </div>
                  <EntryActions entry={entry} eventId={eventId} isJudge={userIsJudge} />
                </li>
              ))}
            </ul>
          </section>
        ))}

      {entries.length === 0 && (
        <p className="text-sm text-muted-foreground">
          {catalogNumber ? 'No cat with this number in this event.' : 'No cats in this event yet.'}
        </p>
      )}
    </>
  )
}
