// @vitest-environment node

import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { getPayload, type Payload } from 'payload'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

import EntryResultsPage from '@/app/(frontend)/(show)/exhibitor/results/page'
import { EntryDetailView } from '@/features/event-entries/components/entry-detail-view'
import config from '@/payload.config'
import type { Cat, CatEventEntry, Event, User } from '@/payload-types'
import { rateEntry } from '@/features/judging/data/rating'
import { requireUser } from '@/shared/access/require-user'
import type { Role } from '@/shared/access/roles'
import {
  getExhibitorEntry,
  getOngoingEntries,
  getUpcomingEntries,
} from '@/features/event-entries/data/exhibitor-entries'
import { getShowNavigation } from '@/features/ui-top-bar/data/get-show-navigation'

vi.mock('@/shared/access/require-user', () => ({ requireUser: vi.fn() }))
vi.mock('next/navigation', () => ({
  notFound: () => {
    throw new Error('notFound')
  },
  redirect: (url: string) => {
    throw new Error(`redirect:${url}`)
  },
}))

describe('Exhibitor cat entries', () => {
  let payload: Payload
  let databaseDir: string
  let owner: User
  let otherOwner: User
  let newExhibitor: User
  let judge: User
  let activeEvent: Event
  let ownEntry: CatEventEntry
  let otherEntry: CatEventEntry
  let inactiveShowEntry: CatEventEntry

  const signInAs = (user: User) => {
    vi.mocked(requireUser).mockResolvedValue({
      payload,
      user: { ...user, collection: 'users' },
    })
  }

  const createUser = (email: string, name: string, roles: Role[]) =>
    payload.create({ collection: 'users', data: { email, password: 'test-password', name, roles } })

  const createCat = (owner: User, name: string, catalogNumber: number) =>
    payload.create({
      collection: 'cats',
      data: {
        name,
        breed: 'Maine Coon',
        color: 'Black',
        sex: 'female',
        birthday: '2024-03-18',
        owner: owner.id,
        wcf_id: `WCF-${catalogNumber}`,
        catalog_number: catalogNumber,
      },
    })

  const createEvent = async (isActive: boolean, judge: User) => {
    const show = await payload.create({
      collection: 'shows',
      data: {
        chief_steward: judge.id,
        organization: 'WCF',
        show_name: isActive ? 'Active show' : 'Old show',
        city: 'Bratislava',
        country: 'Slovakia',
        license_number: 'L#244205',
        start_date: '2026-12-28',
        end_date: '2026-12-29',
        is_active: isActive,
      },
    })
    return payload.create({
      collection: 'events',
      data: {
        show: show.id,
        judge: judge.id,
        steward: judge.id,
        name: 'Table 1',
        event_type: 'table',
        event_date: '2026-12-28',
        status: 'planned',
      },
    })
  }

  const createEntry = (cat: Cat, event: { id: number }, queueNumber: number) =>
    payload.create({
      collection: 'cat-event-entries',
      data: { cat: cat.id, event: event.id, queue_number: queueNumber, cat_status: 'waiting' },
    })

  beforeAll(async () => {
    databaseDir = await mkdtemp(path.join(tmpdir(), 'bestcat-exhibitor-'))
    const payloadConfig = await config
    payload = await getPayload({
      key: databaseDir,
      config: {
        ...payloadConfig,
        secret: 'exhibitor-test-secret',
        db: {
          ...payloadConfig.db,
          init: (args) => ({
            ...payloadConfig.db.init(args),
            clientConfig: { url: `file:${path.join(databaseDir, 'payload.db')}` },
          }),
        },
      },
    })

    owner = await createUser('owner@example.com', 'Owner', ['exhibitor'])
    otherOwner = await createUser('other@example.com', 'Other owner', ['exhibitor'])
    newExhibitor = await createUser('new-exhibitor@example.com', 'New exhibitor', ['exhibitor'])
    judge = await createUser('judge@example.com', 'Judge', ['judge'])

    // The old show is created first, so it is inactive when the active one is added.
    const oldEvent = await createEvent(false, judge)
    activeEvent = await createEvent(true, judge)

    const ownCat = await createCat(owner, 'Luna', 128)
    const otherCat = await createCat(otherOwner, 'Bella', 135)

    ownEntry = await createEntry(ownCat, activeEvent, 2)
    otherEntry = await createEntry(otherCat, activeEvent, 1)
    inactiveShowEntry = await createEntry(ownCat, oldEvent, 1)
  })

  afterAll(async () => {
    await payload?.destroy()
    if (databaseDir) await rm(databaseDir, { recursive: true, force: true })
  })

  it("lists only the user's own cats in the active show", async () => {
    signInAs(owner)
    expect(await getUpcomingEntries()).toStrictEqual([
      {
        id: ownEntry.id,
        cat_status: 'waiting',
        cat: { name: 'Luna', catalog_number: 128, breed: 'Maine Coon' },
        event: {
          id: activeEvent.id,
          name: 'Table 1',
          event_date: activeEvent.event_date,
          event_time: activeEvent.event_time,
        },
      },
    ])
  })

  it('allows the cat owner to open the detail and hides other exhibitors’ entries', async () => {
    signInAs(owner)
    expect(await getExhibitorEntry(ownEntry.id)).toStrictEqual({
      cat: {
        name: 'Luna',
        catalog_number: 128,
        breed: 'Maine Coon',
        color: 'Black',
        sex: 'female',
      },
      event: { name: 'Table 1', event_type: 'table', judgeName: 'Judge' },
      cat_status: 'waiting',
      called_at: ownEntry.called_at,
      queue_number: 2,
      title: ownEntry.title,
      score: ownEntry.score,
      place: ownEntry.place,
    })
    await expect(EntryDetailView({ id: otherEntry.id })).rejects.toThrow('notFound')
    signInAs(otherOwner)
    await expect(EntryDetailView({ id: ownEntry.id })).rejects.toThrow('notFound')
  })

  it('still shows own entries from older shows in the detail', async () => {
    signInAs(owner)
    expect(await getExhibitorEntry(inactiveShowEntry.id)).toMatchObject({
      queue_number: 1,
    })
  })

  it('opens the exhibitor views before the user owns any cats', async () => {
    signInAs(newExhibitor)
    expect(getShowNavigation(newExhibitor).links).toContainEqual(
      expect.objectContaining({ label: 'My Entries' }),
    )
    await expect(EntryResultsPage()).resolves.toBeTruthy()

    signInAs(judge)
    await expect(EntryResultsPage()).rejects.toThrow('redirect:/')

    signInAs({ ...owner, roles: [] })
    await expect(EntryResultsPage()).rejects.toThrow('redirect:/')
    await expect(getExhibitorEntry(ownEntry.id)).resolves.toBeNull()
  })

  it('links to the saved result while the event is still ongoing', async () => {
    await payload.update({ collection: 'events', id: activeEvent.id, data: { status: 'ongoing' } })
    await payload.update({
      collection: 'cat-event-entries',
      id: ownEntry.id,
      data: { cat_status: 'called' },
    })
    signInAs(owner)

    const entryLink = `href="/exhibitor/entries/${ownEntry.id}"`
    expect(await getOngoingEntries()).toMatchObject([
      { id: ownEntry.id, cat_status: 'called', queue_number: 2 },
    ])
    expect(renderToStaticMarkup(await EntryResultsPage())).not.toContain(entryLink)

    await rateEntry(payload, { ...judge, collection: 'users' }, activeEvent.id, ownEntry.id, {
      score: 9,
    })

    const results = renderToStaticMarkup(await EntryResultsPage())
    expect(results).toContain(entryLink)
    expect(results).toContain('Score 9/10')
  })
})
