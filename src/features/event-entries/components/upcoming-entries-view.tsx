import Link from 'next/link'

import { Badge } from '@/shared/components/ui/badge'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/shared/components/ui/card'
import { formatScheduleDate, getCatStatus } from '@/shared/presentation/judging'

import { getUpcomingEntries } from '../data/exhibitor-entries'
import { groupEntriesByEvent } from '../presentation/entries'
import { EntriesNavigation } from './entries-navigation'

export async function UpcomingEntriesView() {
  const upcomingGroups = groupEntriesByEvent(await getUpcomingEntries(), 'asc')

  return (
    <>
      <EntriesNavigation activeTab="upcoming" />

      <section aria-label="Upcoming entries" className="flex flex-col gap-3">
        <h1 className="text-lg font-semibold">Upcoming events</h1>
        {upcomingGroups.length > 0 ? (
          <ul className="flex flex-col gap-3">
            {upcomingGroups.map(({ event, entries: eventEntries }) => (
              <li key={event.id}>
                <Card size="sm">
                  <CardHeader>
                    <CardTitle>
                      <h2 className="text-base font-semibold">{event.name}</h2>
                    </CardTitle>
                    <CardDescription>
                      <time dateTime={event.event_date}>
                        {formatScheduleDate(event.event_date.slice(0, 10))}
                        {' · '}
                        {event.event_time ?? 'Time to be announced'}
                      </time>
                      {' · Upcoming'}
                    </CardDescription>
                  </CardHeader>
                  <CardContent>
                    <ul className="flex flex-col">
                      {eventEntries.map((entry) => (
                        <li key={entry.id} className="border-t pt-2 first:border-t-0 first:pt-0">
                          <Link
                            href={`/exhibitor/entries/${entry.id}`}
                            className="flex items-center justify-between gap-3 pb-3"
                          >
                            <span className="min-w-0">
                              <span className="block font-medium">
                                #{entry.cat.catalog_number} {entry.cat.name}
                              </span>
                              <span className="block text-sm text-muted-foreground">
                                {entry.cat.breed}
                              </span>
                            </span>
                            <Badge className="shrink-0" variant="secondary">
                              {getCatStatus(entry.cat_status).label}
                            </Badge>
                          </Link>
                        </li>
                      ))}
                    </ul>
                  </CardContent>
                </Card>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted-foreground">You have no upcoming entries.</p>
        )}
      </section>
    </>
  )
}
