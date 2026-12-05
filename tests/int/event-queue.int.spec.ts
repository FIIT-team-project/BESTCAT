// @vitest-environment node

import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { getPayload, type Payload } from 'payload'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import config from '@/payload.config'
import type { Admin, CatEventEntry, Event, User } from '@/payload-types'
import {
  QueueEntryError,
  callEntry,
  findEventEntries,
  markEntryAbsent,
  revertEntry,
} from '@/features/event-queue/data/queue'
import { EventQueue } from '@/features/event-queue/components/event-queue'
import { normalizePhoneNumber } from '@/features/event-queue/notifications/sms'
import { JudgingEntryError, rateEntry } from '@/features/judging/data/rating'
import { findOngoingEvents } from '@/features/live-calling/data/ongoing-events'
import { findPublicTableQueues } from '@/features/live-calling/data/public-queues'
import { findScheduledEvents } from '@/features/show-schedule/data/scheduled-events'
import { StaffEvents } from '@/features/staff-events/components/staff-events'
import { requireUser } from '@/shared/access/require-user'
import { requireJudge } from '@/features/judging/access/require-judge'
import { isEventRole } from '@/shared/access/is-event-role'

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
  const createUser = async (email: string, name: string, phone_number?: string) =>
    asUser(
      await payload.create({
        collection: 'users',
        data: { email, password: 'test-password', name, phone_number },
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

    judge = await createUser('judge@example.com', 'Judge')
    steward = await createUser('steward@example.com', 'Steward')
    outsider = await createUser('outsider@example.com', 'Outsider')
    chiefSteward = await createUser('chief@example.com', 'Chief steward')
    owner = await createUser('owner@example.com', 'Owner', '0900 123 456')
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
    expect(await EventQueue({ eventId: event.id })).toBeTruthy()
    expect(isEventRole(event.judge, judge)).toBe(true)
    expect(isEventRole(event.steward, judge)).toBe(false)
    expect((await requireJudge(event.id)).event.id).toBe(event.id)
    await expect(requireJudge(999999)).rejects.toThrow('notFound')

    vi.mocked(requireUser).mockResolvedValue({ payload, user: steward })
    expect(await EventQueue({ eventId: event.id })).toBeTruthy()
    expect(isEventRole(event.judge, steward)).toBe(false)
    expect(isEventRole(event.steward, steward)).toBe(true)
    await expect(requireJudge(event.id)).rejects.toThrow('notFound')
    await expect(EventQueue({ eventId: otherEvent.id })).rejects.toThrow('notFound')

    vi.mocked(requireUser).mockResolvedValue({ payload, user: outsider })
    expect(await EventQueue({ eventId: otherEvent.id })).toBeTruthy()
    await expect(EventQueue({ eventId: event.id })).rejects.toThrow('notFound')
    expect(isEventRole(event.judge, { ...admin, id: judge.id })).toBe(false)
    expect(isEventRole(event.steward, { ...admin, id: steward.id })).toBe(false)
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
    const listing = renderToStaticMarkup(await StaffEvents())
    expect(listing).toContain(event.name)
    expect(listing).toContain(otherEvent.name)
    expect(listing).not.toContain('Open queue')
    await expect(EventQueue({ eventId: event.id })).rejects.toThrow('notFound')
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
    expect(await entryIds(chiefSteward)).toEqual([])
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
    await expect(changeEntry(chiefSteward, { cat_status: 'called' })).rejects.toThrow()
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
    await expect(changeEvent(admin)).resolves.toMatchObject({ status: 'planned' })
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

  it('filters the queue by catalog number', async () => {
    expect(await findEventEntries(payload, steward, event.id, 254)).toHaveLength(1)
    expect(await findEventEntries(payload, steward, event.id, 1)).toHaveLength(0)
  })

  it('normalizes Slovak phone numbers for Brevo', () => {
    expect(normalizePhoneNumber('+421 900 123 456')).toBe('421900123456')
    expect(normalizePhoneNumber('00421900123456')).toBe('421900123456')
    expect(normalizePhoneNumber('0900 123 456')).toBe('421900123456')
  })
})
