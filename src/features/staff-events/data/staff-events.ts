import 'server-only'

import { canAccessJudgingQueue } from '@/shared/access/judging-queue'
import { requireStaff } from '@/shared/access/require-staff'

export async function getStaffEvents() {
  const { payload, user, show, isChiefSteward } = await requireStaff()
  const { docs: events } = await payload.find({
    collection: 'events',
    user,
    overrideAccess: false,
    where: {
      show: { equals: show.id },
      ...(!isChiefSteward && {
        or: [{ judge: { equals: user.id } }, { steward: { equals: user.id } }],
      }),
    },
    sort: ['-event_date', '-event_time'],
    pagination: false,
    depth: 1,
    select: {
      name: true,
      event_date: true,
      event_time: true,
      status: true,
      judge: true,
      steward: true,
    },
    populate: { users: { name: true } },
  })

  return events.map((event) => ({
    id: event.id,
    name: event.name,
    day: event.event_date.slice(0, 10),
    time: event.event_time,
    status: event.status,
    judgeName: typeof event.judge === 'object' ? event.judge?.name : undefined,
    stewardName: typeof event.steward === 'object' ? event.steward?.name : undefined,
    canOpenQueue: canAccessJudgingQueue(event, user),
  }))
}
