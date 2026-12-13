import { Card, CardDescription, CardHeader, CardTitle } from '@/shared/components/ui/card'
import { Empty, EmptyHeader, EmptyTitle } from '@/shared/components/ui/empty'
import { formatScheduleDate } from '@/shared/presentation/judging'

import { getShowSchedule } from '../data/scheduled-events'

const eventSections = [
  { status: 'ongoing', label: 'Ongoing' },
  { status: 'planned', label: 'Upcoming' },
  { status: 'finished', label: 'Finished' },
] as const

export async function ShowScheduleView() {
  const { hasActiveShow, events } = await getShowSchedule()
  const sections = eventSections
    .map((section) => ({
      ...section,
      events: events.filter((event) => event.status === section.status),
    }))
    .filter((section) => section.events.length > 0)

  return (
    <>
      {sections.length > 0 ? (
        sections.map(({ status, label, events: sectionEvents }) => (
          <section
            key={status}
            aria-labelledby={`events-${status}`}
            className="flex flex-col gap-2"
          >
            <h2 id={`events-${status}`} className="text-lg font-semibold">
              {label}
            </h2>
            <ol className="flex flex-col gap-3">
              {sectionEvents.map((event) => {
                const time = event.event_time

                return (
                  <li key={event.id}>
                    <Card size="sm">
                      <CardHeader>
                        <CardTitle>
                          <h3>{event.name}</h3>
                        </CardTitle>
                        <CardDescription>
                          <time dateTime={event.day}>{formatScheduleDate(event.day)}</time>
                          {' · '}
                          {time ? <time dateTime={time}>{time}</time> : 'Time to be announced'}
                        </CardDescription>
                      </CardHeader>
                    </Card>
                  </li>
                )
              })}
            </ol>
          </section>
        ))
      ) : (
        <Empty>
          <EmptyHeader>
            <EmptyTitle>
              {hasActiveShow ? 'No events are scheduled.' : 'No show is currently active.'}
            </EmptyTitle>
          </EmptyHeader>
        </Empty>
      )}
    </>
  )
}
