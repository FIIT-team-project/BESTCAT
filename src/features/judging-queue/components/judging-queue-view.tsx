import Link from 'next/link'

import { Button, buttonVariants } from '@/shared/components/ui/button'
import { Input } from '@/shared/components/ui/input'
import { eventTypeLabels, formatTime } from '@/shared/presentation/judging'

import { absentAction, callAction, revertAction } from '../actions'
import { getJudgingQueue, type QueueEntry } from '../data/queue'

type Section = {
  title: string
  entries: QueueEntry[]
}

function EntryActions({
  entryId,
  status,
  eventId,
  isJudge,
}: {
  entryId: QueueEntry['id']
  status: QueueEntry['cat_status']
  eventId: number
  isJudge: boolean
}) {
  const hidden = (
    <>
      <input type="hidden" name="entryId" value={entryId} />
      <input type="hidden" name="eventId" value={eventId} />
    </>
  )
  const details = isJudge && (
    <Link
      href={`/staff/events/${eventId}/judging/${entryId}`}
      className={buttonVariants({ size: 'sm' })}
    >
      Details
    </Link>
  )

  switch (status) {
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

export async function JudgingQueueView({
  eventId,
  catalogNumber,
}: {
  eventId: number
  catalogNumber?: string
}) {
  const parsedCatalogNumber =
    catalogNumber && /^\d+$/.test(catalogNumber.trim()) ? Number(catalogNumber.trim()) : undefined
  const { event, userIsJudge, entries, counts } = await getJudgingQueue(
    eventId,
    parsedCatalogNumber,
  )

  const byStatus = (...statuses: QueueEntry['cat_status'][]) =>
    entries.filter((entry) => statuses.includes(entry.cat_status))

  const sections: Section[] = [
    { title: 'Called', entries: byStatus('called') },
    { title: 'Waiting', entries: byStatus('registered', 'waiting') },
    { title: 'Absent', entries: byStatus('absent') },
    { title: 'Done', entries: byStatus('exhibited', 'rated') },
  ]

  const stats = [
    { label: 'Total', value: counts.total },
    { label: 'Called', value: counts.called },
    { label: 'Waiting', value: counts.waiting },
    { label: 'Absent', value: counts.absent },
  ]

  return (
    <>
      <header className="text-center">
        <h1 className="text-2xl font-semibold">{event.name}</h1>
        <p className="text-sm text-muted-foreground">
          {eventTypeLabels[event.event_type]} · {event.showName}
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
          name="catalogNumber"
          type="search"
          inputMode="numeric"
          placeholder="Search cat by number…"
          defaultValue={catalogNumber}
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
                  <EntryActions
                    entryId={entry.id}
                    status={entry.cat_status}
                    eventId={eventId}
                    isJudge={userIsJudge}
                  />
                </li>
              ))}
            </ul>
          </section>
        ))}

      {entries.length === 0 && (
        <p className="text-sm text-muted-foreground">
          {parsedCatalogNumber
            ? 'No cat with this number in this event.'
            : 'No cats in this event yet.'}
        </p>
      )}
    </>
  )
}
