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
import { getCatStatus } from '../presentation/cat-status'
import { formatScheduleDate, groupEntriesByEvent } from '../presentation/entries'
import { EntriesNavigation } from './entries-navigation'

export async function EntryResults() {
  const { payload, user } = await requireExhibitor()
  const entries = await findExhibitorEntries(payload, user)
  const resultGroups = groupEntriesByEvent(
    entries.filter(
      (entry) =>
        entry.event.status === 'finished' ||
        (entry.event.status === 'ongoing' && entry.cat_status === 'rated'),
    ),
    'desc',
  )

  return (
    <>
      <EntriesNavigation activeTab="results" />

      <section aria-labelledby="results-heading" className="flex flex-col gap-3">
        <h1 id="results-heading" className="text-lg font-semibold">
          Results
        </h1>
        {resultGroups.length > 0 ? (
          <ul className="flex flex-col gap-3">
            {resultGroups.map(({ event, entries: eventEntries }) => (
              <li key={event.id}>
                <Card size="sm">
                  <CardHeader>
                    <CardTitle>
                      <h2 className="text-base font-semibold">{event.name}</h2>
                    </CardTitle>
                    <CardDescription>
                      <time dateTime={event.event_date}>
                        {formatScheduleDate(event.event_date.slice(0, 10))}
                      </time>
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
                                {entry.cat_status === 'rated'
                                  ? [
                                      entry.title,
                                      entry.place != null ? `Place ${entry.place}` : undefined,
                                      entry.score != null ? `Score ${entry.score}/10` : undefined,
                                    ]
                                      .filter(Boolean)
                                      .join(' · ') || 'Rating available'
                                  : 'No result recorded'}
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
          <p className="text-sm text-muted-foreground">No results are available yet.</p>
        )}
      </section>
    </>
  )
}
