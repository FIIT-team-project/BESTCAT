import Link from 'next/link'

import { Card, CardDescription, CardHeader, CardTitle } from '@/shared/components/ui/card'
import { Empty, EmptyHeader, EmptyTitle } from '@/shared/components/ui/empty'
import { roleNavigationLinks } from '@/shared/navigation/role-navigation-links'
import { formatScheduleDate } from '@/shared/presentation/judging'

import { getStaffEvents } from '../data/staff-events'

const eventSections = [
  { status: 'ongoing', label: 'Ongoing' },
  { status: 'planned', label: 'Upcoming' },
  { status: 'finished', label: 'Finished' },
] as const

export async function StaffEventsView() {
  const events = await getStaffEvents()

  const sections = eventSections
    .map((section) => ({
      ...section,
      events: events.filter((event) => event.status === section.status),
    }))
    .filter((section) => section.events.length > 0)

  return (
    <>
      <header>
        <h1 className="text-2xl font-semibold">{roleNavigationLinks.judge.label}</h1>
      </header>

      {sections.map(({ status, label, events }) => (
        <section key={status} aria-labelledby={`events-${status}`} className="flex flex-col gap-2">
          <h2 id={`events-${status}`} className="text-lg font-semibold">
            {label}
          </h2>
          <ol className="flex flex-col gap-3">
            {events.map((event) => {
              const { day, time } = event

              const card = (
                <Card size="sm" className="transition-colors group-hover/event-link:bg-muted/50">
                  <CardHeader>
                    <CardTitle>
                      <h3>{event.name}</h3>
                    </CardTitle>
                    <CardDescription>
                      <time dateTime={day}>{formatScheduleDate(day)}</time>
                      {' · '}
                      {time ? <time dateTime={time}>{time}</time> : 'Time to be announced'}
                    </CardDescription>
                    <CardDescription>
                      Judge: {event.judgeName ?? 'Unassigned'}
                      {' · Steward: '}
                      {event.stewardName ?? 'Unassigned'}
                    </CardDescription>
                  </CardHeader>
                </Card>
              )

              return (
                <li key={event.id}>
                  {event.canOpenQueue ? (
                    <Link
                      aria-label={`Open queue for ${event.name}`}
                      href={`/staff/events/${event.id}/judging-queue`}
                      className="group/event-link block rounded-xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                    >
                      {card}
                    </Link>
                  ) : (
                    card
                  )}
                </li>
              )
            })}
          </ol>
        </section>
      ))}

      {events.length === 0 && (
        <Empty>
          <EmptyHeader>
            <EmptyTitle>No staff events available.</EmptyTitle>
          </EmptyHeader>
        </Empty>
      )}
    </>
  )
}
