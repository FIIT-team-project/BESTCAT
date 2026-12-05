import Link from 'next/link'

import { Card, CardDescription, CardHeader, CardTitle } from '@/shared/components/ui/card'
import { Empty, EmptyHeader, EmptyTitle } from '@/shared/components/ui/empty'
import { isEventRole } from '@/shared/access/is-event-role'
import { formatScheduleDate } from '@/features/event-entries/presentation/entries'
import { showRoleLinks } from '@/shared/navigation/show-role-links'

import { requireStaffShow } from '../access/require-staff-show'
import { findStaffEvents } from '../data/staff-events'

const eventSections = [
  { status: 'ongoing', label: 'Ongoing' },
  { status: 'planned', label: 'Upcoming' },
  { status: 'finished', label: 'Finished' },
] as const

export async function StaffEvents() {
  const { payload, user, show, isChiefSteward } = await requireStaffShow()
  const events = await findStaffEvents(payload, user, show.id, isChiefSteward)

  const sections = eventSections
    .map((section) => ({
      ...section,
      events: events.filter((event) => event.status === section.status),
    }))
    .filter((section) => section.events.length > 0)

  return (
    <>
      <header>
        <h1 className="text-2xl font-semibold">{showRoleLinks.judge.label}</h1>
      </header>

      {sections.map(({ status, label, events }) => (
        <section key={status} aria-labelledby={`events-${status}`} className="flex flex-col gap-2">
          <h2 id={`events-${status}`} className="text-lg font-semibold">
            {label}
          </h2>
          <ol className="flex flex-col gap-3">
            {events.map((event) => {
              const day = event.event_date.slice(0, 10)
              const time = event.event_time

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
                      Judge:{' '}
                      {typeof event.judge === 'object'
                        ? (event.judge?.name ?? 'Unassigned')
                        : 'Unassigned'}
                      {' · Steward: '}
                      {typeof event.steward === 'object'
                        ? (event.steward?.name ?? 'Unassigned')
                        : 'Unassigned'}
                    </CardDescription>
                  </CardHeader>
                </Card>
              )

              return (
                <li key={event.id}>
                  {isEventRole(event.judge, user) || isEventRole(event.steward, user) ? (
                    <Link
                      aria-label={`Open queue for ${event.name}`}
                      href={`/staff/events/${event.id}/steward`}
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
