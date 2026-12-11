// @vitest-environment node

import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { getPayload, type Payload } from 'payload'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import RateEntryPage from '@/app/(frontend)/(show)/staff/events/[eventId]/judging/[entryId]/page'
import config from '@/payload.config'
import type { Admin, CatEventEntry, Event, User } from '@/payload-types'
import {
  QueueEntryError,
  callEntry,
  getJudgingQueue,
  markEntryAbsent,
  revertEntry,
} from '@/features/judging-queue/data/queue'
import { JudgingQueueView } from '@/features/judging-queue/components/judging-queue-view'
import { normalizePhoneNumber } from '@/features/judging-queue/notifications/sms'
import { JudgingView } from '@/features/judging/components/judging-view'
import { getJudgingEntry, JudgingEntryError, rateEntry } from '@/features/judging/data/rating'
import { findOngoingEvents } from '@/features/calling-board/data/ongoing-events'
import { findPublicTableQueues } from '@/features/calling-board/data/public-queues'
import { findScheduledEvents } from '@/features/show-schedule/data/scheduled-events'
import { StaffEventsView } from '@/features/staff-events/components/staff-events-view'
import { getShowNavigation } from '@/features/ui-top-bar/data/get-show-navigation'
import { requireUser } from '@/shared/access/require-user'
import { isJudge, requireJudge } from '@/shared/access/judge'
import { isSteward } from '@/shared/access/is-steward'
import type { Role } from '@/shared/access/roles'

vi.mock('@/shared/access/require-user', () => ({ requireUser: vi.fn() }))
vi.mock('next/navigation', () => ({
  notFound: () => {
    throw new Error('notFound')
  },
}))

type AsUser = User & { collection: 'users' }

describe('Event queue', () => {
  let payload: Payload
  let databaseDir: string
  let judge: AsUser
  let steward: AsUser
  let outsider: AsUser
  let chiefSteward: AsUser
  let owner: AsUser
  let admin: Admin & { collection: 'admins' }
  let event: Event
  let otherEvent: Event
  let entry: CatEventEntry

  const asUser = (user: User): AsUser => ({ ...user, collection: 'users' })
  const createUser = async (email: string, name: string, roles: Role[], phone_number?: string) =>
    asUser(
      await payload.create({
        collection: 'users',
        data: { email, password: 'test-password', name, roles, phone_number },
      }),
    )
  const reload = () => payload.findByID({ collection: 'cat-event-entries', id: entry.id })

  beforeAll(async () => {
    databaseDir = await mkdtemp(path.join(tmpdir(), 'bestcat-queue-'))
    const payloadConfig = await config
    payload = await getPayload({
      key: databaseDir,
      disableOnInit: true,
      config: {
        ...payloadConfig,
        secret: 'queue-test-secret',
        db: {
          ...payloadConfig.db,
          init: (args) => ({
            ...payloadConfig.db.init(args),
            clientConfig: { url: `file:${path.join(databaseDir, 'payload.db')}` },
          }),
        },
      },
    })

    judge = await createUser('judge@example.com', 'Judge', ['judge'])
    steward = await createUser('steward@example.com', 'Steward', ['steward'])
    outsider = await createUser('outsider@example.com', 'Outsider', ['judge', 'steward'])
    chiefSteward = await createUser('chief@example.com', 'Chief steward', ['chief-steward'])
    owner = await createUser('owner@example.com', 'Owner', ['exhibitor'], '0900 123 456')
    admin = {
      ...(await payload.create({
        collection: 'admins',
        data: { email: 'admin@example.com', password: 'test-password' },
      })),
      collection: 'admins',
    }

    const show = await payload.create({
      collection: 'shows',
      data: {
        chief_steward: chiefSteward.id,
        organization: 'WCF',
        show_name: 'Test show',
        city: 'Bratislava',
        country: 'Slovakia',
        license_number: 'L#244205',
        start_date: '2026-12-28',
        end_date: '2026-12-28',
        is_active: true,
      },
    })
    event = await payload.create({
      collection: 'events',
      data: {
        show: show.id,
        judge: judge.id,
        steward: steward.id,
        name: 'Table 5',
        event_type: 'table',
        event_date: '2026-12-28',
        status: 'planned',
      },
    })
    otherEvent = await payload.create({
      collection: 'events',
      data: {
        show: show.id,
        judge: judge.id,
        steward: outsider.id,
        name: 'Table 6',
        event_type: 'table',
        event_date: '2026-12-28',
        status: 'planned',
      },
    })
    const cat = await payload.create({
      collection: 'cats',
      data: {
        name: 'Luna',
        breed: 'Maine Coon',
        color: 'Black',
        sex: 'female',
        birthday: '2024-03-18',
        owner: owner.id,
        wcf_id: 'WCF-254',
        catalog_number: 254,
      },
    })
    entry = await payload.create({
      collection: 'cat-event-entries',
      data: { cat: cat.id, event: event.id, queue_number: 1, cat_status: 'waiting' },
    })
  })

  beforeEach(async () => {
    await payload.update({
      collection: 'cat-event-entries',
      id: entry.id,
      data: { cat_status: 'waiting', called_at: null, title: null, score: null, place: null },
    })
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  afterAll(async () => {
    await payload?.destroy()
    if (databaseDir) await rm(databaseDir, { recursive: true, force: true })
  })

  it('gives access to the event only to its assigned staff', async () => {
    vi.mocked(requireUser).mockResolvedValue({ payload, user: judge })
    expect(await JudgingQueueView({ eventId: event.id })).toBeTruthy()
    expect(isJudge(event, judge)).toBe(true)
    expect(isSteward(event, judge)).toBe(false)
    expect((await requireJudge(event.id)).event.id).toBe(event.id)
    await expect(requireJudge(999999)).rejects.toThrow('notFound')

    vi.mocked(requireUser).mockResolvedValue({ payload, user: steward })
    expect(await JudgingQueueView({ eventId: event.id })).toBeTruthy()
    expect(isJudge(event, steward)).toBe(false)
    expect(isSteward(event, steward)).toBe(true)
    await expect(requireJudge(event.id)).rejects.toThrow('notFound')
    await expect(JudgingQueueView({ eventId: otherEvent.id })).rejects.toThrow('notFound')

    vi.mocked(requireUser).mockResolvedValue({ payload, user: outsider })
    expect(await JudgingQueueView({ eventId: otherEvent.id })).toBeTruthy()
    await expect(JudgingQueueView({ eventId: event.id })).rejects.toThrow('notFound')

    const formerSteward = { ...steward, roles: [] }
    vi.mocked(requireUser).mockResolvedValue({ payload, user: formerSteward })
    await expect(JudgingQueueView({ eventId: event.id })).rejects.toThrow('notFound')
    await expect(
      payload.update({
        collection: 'cat-event-entries',
        id: entry.id,
        user: formerSteward,
        data: { cat_status: 'called' },
        overrideAccess: false,
      }),
    ).rejects.toThrow()
  })

  it('shows both sections for an exhibitor with staff roles before they have any assignments', async () => {
    const user = await createUser('dual-role@example.com', 'Dual role', [
      'exhibitor',
      'judge',
      'steward',
    ])
    const { links } = getShowNavigation(user)
    expect(links.map((link) => link.label)).toEqual(['My Entries', 'My Events', 'Show'])

    vi.mocked(requireUser).mockResolvedValue({ payload, user })
    const listing = renderToStaticMarkup(await StaffEventsView())
    expect(listing).toContain('No staff events available.')
    await expect(JudgingQueueView({ eventId: event.id })).rejects.toThrow('notFound')
  })

  it('shows planned events on the schedule and only ongoing events on the calling board', async () => {
    const showId = typeof event.show === 'number' ? event.show : event.show.id
    await payload.update({
      collection: 'events',
      id: event.id,
      data: { status: 'ongoing', event_time: '10:00' },
    })

    try {
      expect(await findScheduledEvents(payload, showId)).toMatchObject([
        { id: event.id, status: 'ongoing', event_time: '10:00' },
        { id: otherEvent.id, status: 'planned' },
      ])
      expect(await findOngoingEvents(payload, showId)).toMatchObject([{ id: event.id }])
      expect((await findPublicTableQueues(payload, [event.id])).get(event.id)).toEqual({
        current: null,
        upcoming: [254],
      })
    } finally {
      await payload.update({
        collection: 'events',
        id: event.id,
        data: { status: 'planned', event_time: null },
      })
    }
  })

  it('lets the chief steward list all staff events and only assigned staff open queues', async () => {
    vi.mocked(requireUser).mockResolvedValue({ payload, user: chiefSteward })
    const listing = renderToStaticMarkup(await StaffEventsView())
    expect(listing).toContain(event.name)
    expect(listing).toContain(otherEvent.name)
    expect(listing).not.toContain('Open queue')
    await expect(JudgingQueueView({ eventId: event.id })).rejects.toThrow('notFound')
  })

  it('limits chief steward permissions to the assigned show', async () => {
    const show = await payload.create({
      collection: 'shows',
      data: {
        chief_steward: outsider.id,
        organization: 'WCF',
        show_name: 'Other show',
        city: 'Bratislava',
        country: 'Slovakia',
        license_number: 'L#other',
        start_date: '2026-12-29',
        end_date: '2026-12-29',
        is_active: false,
      },
    })
    const otherShowEvent = await payload.create({
      collection: 'events',
      data: {
        show: show.id,
        judge: outsider.id,
        name: 'Other show table',
        event_type: 'table',
        event_date: '2026-12-29',
        status: 'planned',
      },
    })

    try {
      const { docs } = await payload.find({
        collection: 'events',
        user: chiefSteward,
        overrideAccess: false,
        pagination: false,
        depth: 0,
      })
      expect(docs.map(({ id }) => id)).toEqual(expect.arrayContaining([event.id, otherEvent.id]))
      expect(docs.map(({ id }) => id)).not.toContain(otherShowEvent.id)
    } finally {
      await payload.delete({ collection: 'events', id: otherShowEvent.id })
      await payload.delete({ collection: 'shows', id: show.id })
    }
  })

  it('limits Local API event and entry visibility by assignment and ownership', async () => {
    const eventIds = async (user: AsUser | typeof admin) =>
      (await payload.find({ collection: 'events', user, overrideAccess: false, depth: 0 })).docs
        .map(({ id }) => id)
        .sort()
    const entryIds = async (user: AsUser | typeof admin) =>
      (
        await payload.find({
          collection: 'cat-event-entries',
          user,
          overrideAccess: false,
          depth: 0,
        })
      ).docs.map(({ id }) => id)

    expect(await eventIds(owner)).toEqual([event.id])
    expect(await eventIds(outsider)).toEqual([otherEvent.id])
    expect(await eventIds(admin)).toEqual([event.id, otherEvent.id])
    expect(await entryIds(owner)).toEqual([entry.id])
    expect(await entryIds(steward)).toEqual([entry.id])
    expect(await entryIds(outsider)).toEqual([])
    expect(await entryIds(chiefSteward)).toEqual([entry.id])
    expect(await entryIds(admin)).toEqual([entry.id])
  })

  it('limits Local API writes to the entry fields each staff role may change', async () => {
    const changeEntry = (user: AsUser | typeof admin, data: Partial<CatEventEntry>) =>
      payload.update({
        collection: 'cat-event-entries',
        id: entry.id,
        user,
        data,
        overrideAccess: false,
      })
    const changeEvent = (user: AsUser | typeof admin) =>
      payload.update({
        collection: 'events',
        id: event.id,
        user,
        data: { status: 'planned' },
        overrideAccess: false,
      })

    await expect(changeEntry(owner, { cat_status: 'called' })).rejects.toThrow()
    await expect(changeEntry(chiefSteward, { cat_status: 'called' })).resolves.toMatchObject({
      cat_status: 'called',
    })
    await expect(changeEntry(chiefSteward, { score: 9, cat_status: 'rated' })).rejects.toThrow()
    await changeEntry(chiefSteward, { cat_status: 'waiting' })
    await expect(changeEntry(steward, { score: 9 })).rejects.toThrow()
    await expect(changeEntry(steward, { cat_status: 'rated' })).rejects.toThrow()
    await expect(changeEntry(judge, { event: otherEvent.id })).rejects.toThrow()
    await expect(changeEntry(steward, { cat_status: 'called' })).resolves.toMatchObject({
      cat_status: 'called',
    })
    await expect(changeEntry(judge, { cat_status: 'rated', score: 9 })).resolves.toMatchObject({
      cat_status: 'rated',
      score: 9,
    })
    await expect(changeEntry(admin, { queue_number: 1 })).resolves.toMatchObject({
      queue_number: 1,
    })
    await expect(changeEvent(judge)).rejects.toThrow()
    await expect(changeEvent(chiefSteward)).resolves.toMatchObject({ status: 'planned' })
    await expect(changeEvent(admin)).resolves.toMatchObject({ status: 'planned' })
  })

  it('limits private cat and user fields while preserving assigned staff views', async () => {
    const catId = typeof entry.cat === 'number' ? entry.cat : entry.cat.id
    const cat = await payload.findByID({
      collection: 'cats',
      id: catId,
      user: steward,
      overrideAccess: false,
      depth: 0,
    })
    expect(cat).toMatchObject({ catalog_number: 254, breed: 'Maine Coon', sex: 'female' })
    expect(cat).not.toHaveProperty('owner')
    expect(cat).not.toHaveProperty('name')
    const staffUser = await payload.findByID({
      collection: 'users',
      id: judge.id,
      user: steward,
      overrideAccess: false,
    })
    expect(staffUser.name).toBe('Judge')
    expect(staffUser).not.toHaveProperty('email')
    expect(staffUser).not.toHaveProperty('phone_number')
    const stewardEntry = await payload.findByID({
      collection: 'cat-event-entries',
      id: entry.id,
      user: steward,
      overrideAccess: false,
      depth: 0,
    })
    expect(stewardEntry).not.toHaveProperty('score')
  })

  it('enforces queue transitions even when using the Local API directly', async () => {
    await expect(
      payload.update({
        collection: 'cat-event-entries',
        id: entry.id,
        user: steward,
        overrideAccess: false,
        data: { cat_status: 'absent' },
      }),
    ).rejects.toThrow()
    await expect(
      payload.update({
        collection: 'cat-event-entries',
        id: entry.id,
        user: judge,
        overrideAccess: false,
        data: { cat_status: 'rated', score: 9 },
      }),
    ).rejects.toThrow()
  })

  it('rejects queue changes and ratings when the entry belongs to a different event', async () => {
    await expect(callEntry(payload, judge, otherEvent.id, entry.id)).rejects.toThrow(
      'Entry not found.',
    )
    await callEntry(payload, judge, event.id, entry.id)
    await expect(rateEntry(payload, judge, otherEvent.id, entry.id, { score: 9 })).rejects.toThrow(
      'Entry not found.',
    )
    expect(await reload()).toMatchObject({ cat_status: 'called', score: null })
  })

  it('calls a cat, records the time and logs the SMS without a Brevo key', async () => {
    vi.stubEnv('BREVO_API_KEY', '')
    const fetchSpy = vi.spyOn(globalThis, 'fetch')
    const logSpy = vi.spyOn(payload.logger, 'info')

    await callEntry(payload, steward, event.id, entry.id)

    const called = await reload()
    expect(called.cat_status).toBe('called')
    expect(called.called_at).toBeTruthy()
    expect(fetchSpy).not.toHaveBeenCalled()
    expect(logSpy).toHaveBeenCalledWith(
      expect.objectContaining({ to: '421900123456', text: expect.stringContaining('#254') }),
    )
  })

  it('lets the judge manage the queue but not outsiders', async () => {
    await expect(callEntry(payload, outsider, event.id, entry.id)).rejects.toBeInstanceOf(
      QueueEntryError,
    )
    await callEntry(payload, judge, event.id, entry.id)
    expect((await reload()).cat_status).toBe('called')
  })

  it('marks a called cat absent and reverts it to waiting', async () => {
    await callEntry(payload, steward, event.id, entry.id)
    await markEntryAbsent(payload, steward, event.id, entry.id)
    expect((await reload()).cat_status).toBe('absent')

    await revertEntry(payload, steward, event.id, entry.id)
    const reverted = await reload()
    expect(reverted.cat_status).toBe('waiting')
    expect(reverted.called_at).toBeNull()

    await expect(markEntryAbsent(payload, steward, event.id, entry.id)).rejects.toBeInstanceOf(
      QueueEntryError,
    )
  })

  it('returns only the judging fields from the data layer to the assigned judge', async () => {
    const ids = { eventId: event.id, entryId: entry.id }
    vi.mocked(requireUser).mockResolvedValue({ payload, user: steward })
    await expect(getJudgingEntry(event.id, entry.id)).resolves.toBeNull()
    await expect(JudgingView(ids)).rejects.toThrow('notFound')

    vi.mocked(requireUser).mockResolvedValue({ payload, user: judge })
    const dto = await getJudgingEntry(event.id, entry.id)
    expect(dto).toStrictEqual({
      event: { id: event.id, name: event.name },
      cat: {
        catalog_number: 254,
        breed: 'Maine Coon',
        birthday: expect.stringMatching(/^2024-03-18/),
        sex: 'female',
        show_class: null,
      },
      status: 'waiting',
      rating: { id: entry.id, title: null, score: null, place: null },
    })
    const view = await RateEntryPage({
      params: Promise.resolve({ eventId: String(event.id), entryId: String(entry.id) }),
    })
    expect(view.props).toStrictEqual(ids)
    await expect(JudgingView(ids)).resolves.toBeTruthy()
  })

  it('lets only the judge rate a called cat', async () => {
    const rating = { title: 'EX1', score: 9, place: 1 }
    await expect(rateEntry(payload, judge, event.id, entry.id, rating)).rejects.toThrow(
      'Only called cats',
    )

    await callEntry(payload, steward, event.id, entry.id)
    await expect(rateEntry(payload, steward, event.id, entry.id, rating)).rejects.toBeInstanceOf(
      JudgingEntryError,
    )
    await rateEntry(payload, judge, event.id, entry.id, rating)

    expect(await reload()).toMatchObject({ ...rating, cat_status: 'rated' })
  })

  it('rejects a score outside 0–10', async () => {
    await callEntry(payload, steward, event.id, entry.id)
    await expect(
      rateEntry(payload, judge, event.id, entry.id, {
        title: null,
        score: 11,
        place: null,
      }),
    ).rejects.toThrow()
  })

  it('filters the queue DTO without filtering its totals', async () => {
    vi.mocked(requireUser).mockResolvedValue({ payload, user: steward })
    const counts = { total: 1, called: 0, waiting: 1, absent: 0 }
    expect(await getJudgingQueue(event.id, 254)).toStrictEqual({
      event: { name: event.name, event_type: 'table', showName: 'Test show' },
      userIsJudge: false,
      entries: [
        {
          id: entry.id,
          cat_status: 'waiting',
          called_at: null,
          cat: { catalog_number: 254, breed: 'Maine Coon', sex: 'female' },
        },
      ],
      counts,
    })
    expect(await getJudgingQueue(event.id, 1)).toMatchObject({ entries: [], counts })
  })

  it('normalizes Slovak phone numbers for Brevo', () => {
    expect(normalizePhoneNumber('+421 900 123 456')).toBe('421900123456')
    expect(normalizePhoneNumber('00421900123456')).toBe('421900123456')
    expect(normalizePhoneNumber('0900 123 456')).toBe('421900123456')
  })
})
