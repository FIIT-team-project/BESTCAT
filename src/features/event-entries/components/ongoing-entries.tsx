import Link from 'next/link'

import { Badge } from '@/shared/components/ui/badge'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/shared/components/ui/card'

import { requireExhibitor } from '../access/require-exhibitor'
import { findExhibitorEntries } from '../data/exhibitor-entries'
import { formatTime, getCatStatus } from '../presentation/cat-status'
import { formatScheduleDate, groupEntriesByEvent } from '../presentation/entries'
import { EntriesNavigation } from './entries-navigation'

export async function OngoingEntries() {
  const { payload, user } = await requireExhibitor()
  const entries = await findExhibitorEntries(payload, user)
  const ongoingEntries = entries.filter((entry) => entry.event.status === 'ongoing')
  const sections = [
    {
      id: 'called-heading',
      title: 'Called now',
      groups: groupEntriesByEvent(
        ongoingEntries.filter((entry) => entry.cat_status === 'called'),
        'asc',
      ),
      empty: 'No entries are currently called.',
    },
    {
      id: 'waiting-heading',
      title: 'Waiting',
      groups: groupEntriesByEvent(
        ongoingEntries.filter(
          (entry) => entry.cat_status === 'registered' || entry.cat_status === 'waiting',
        ),
        'asc',
      ),
      empty: 'No cats are waiting at ongoing events.',
    },
  ]

  return (
    <>
      <EntriesNavigation activeTab="ongoing" />

      <div className="flex flex-col gap-6">
        {sections.map(({ id, title, groups, empty }, index) => {
          const SectionHeading = index === 0 ? 'h1' : 'h2'
          const EventHeading = index === 0 ? 'h2' : 'h3'

          return (
            <section key={id} aria-labelledby={id} className="flex flex-col gap-2">
              <SectionHeading id={id} className="text-lg font-semibold">
                {title}
              </SectionHeading>
              {groups.length > 0 ? (
                <ul className="flex flex-col gap-3">
                  {groups.map(({ event, entries: eventEntries }) => (
                    <li key={event.id}>
                      <Card size="sm">
                        <CardHeader>
                          <CardTitle>
                            <EventHeading className="text-base font-semibold">
                              {event.name}
                            </EventHeading>
                          </CardTitle>
                          <CardDescription>
                            <time dateTime={event.event_date}>
                              {formatScheduleDate(event.event_date.slice(0, 10))}
                              {' · '}
                              {event.event_time ?? 'Time to be announced'}
                            </time>
                          </CardDescription>
                        </CardHeader>
                        <CardContent>
                          <ul className="flex flex-col">
                            {eventEntries.map((entry) => {
                              const called = entry.cat_status === 'called'
                              let detail = `Queue number ${entry.queue_number}`
                              if (called) {
                                detail = entry.called_at
                                  ? `Called at ${formatTime(entry.called_at)}`
                                  : 'Called now'
                              }

                              return (
                                <li
                                  key={entry.id}
                                  className="border-t pt-2 first:border-t-0 first:pt-0"
                                >
                                  <Link
                                    href={`/exhibitor/entries/${entry.id}`}
                                    className="flex items-center justify-between gap-3 pb-3"
                                  >
                                    <span className="min-w-0">
                                      <span className="block font-medium">
                                        #{entry.cat.catalog_number} {entry.cat.name}
                                      </span>
                                      <span className="block text-sm text-muted-foreground">
                                        {entry.cat.breed} · {detail}
                                      </span>
                                    </span>
                                    <Badge
                                      className="shrink-0"
                                      variant={called ? 'default' : 'secondary'}
                                    >
                                      {getCatStatus(entry.cat_status).label}
                                    </Badge>
                                  </Link>
                                </li>
                              )
                            })}
                          </ul>
                        </CardContent>
                      </Card>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-muted-foreground">{empty}</p>
              )}
            </section>
          )
        })}
      </div>
    </>
  )
}
