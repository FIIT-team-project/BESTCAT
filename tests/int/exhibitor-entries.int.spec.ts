// @vitest-environment node

import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { getPayload, type Payload } from 'payload'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

import EntryResultsPage from '@/app/(frontend)/(show)/exhibitor/results/page'
import config from '@/payload.config'
import type { Cat, CatEventEntry, Event, User } from '@/payload-types'
import { rateEntry } from '@/lib/events/queue'
import { requireExhibitor } from '@/lib/exhibitor/currentUser'
import { findExhibitorEntries, findExhibitorEntry } from '@/lib/exhibitor/entries'

vi.mock('@/lib/exhibitor/currentUser', () => ({ requireExhibitor: vi.fn() }))

describe('Exhibitor cat entries', () => {
  let payload: Payload
  let databaseDir: string
  let owner: User
  let otherOwner: User
  let judge: User
  let activeEvent: Event
  let ownEntry: CatEventEntry
  let otherEntry: CatEventEntry
  let inactiveShowEntry: CatEventEntry

  const createUser = (email: string, name: string) =>
    payload.create({ collection: 'users', data: { email, password: 'test-password', name } })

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

    owner = await createUser('owner@example.com', 'Owner')
    otherOwner = await createUser('other@example.com', 'Other owner')
    judge = await createUser('judge@example.com', 'Judge')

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
    const entries = await findExhibitorEntries(payload, owner.id)

    expect(entries.map(({ id }) => id)).toEqual([ownEntry.id])
    expect(entries[0]).toMatchObject({
      cat: { name: 'Luna', catalog_number: 128 },
      event: { name: 'Table 1', show: { show_name: 'Active show' } },
    })
  })

  it('returns an own entry and hides entries of other exhibitors', async () => {
    expect(await findExhibitorEntry(payload, owner.id, ownEntry.id)).toMatchObject({
      id: ownEntry.id,
      cat: { name: 'Luna' },
    })
    expect(await findExhibitorEntry(payload, owner.id, otherEntry.id)).toBeNull()
    expect(await findExhibitorEntry(payload, otherOwner.id, ownEntry.id)).toBeNull()
  })

  it('still shows own entries from older shows in the detail', async () => {
    expect(await findExhibitorEntry(payload, owner.id, inactiveShowEntry.id)).not.toBeNull()
  })

  it('links to the saved result while the event is still ongoing', async () => {
    await payload.update({ collection: 'events', id: activeEvent.id, data: { status: 'ongoing' } })
    await payload.update({
      collection: 'cat-event-entries',
      id: ownEntry.id,
      data: { cat_status: 'called' },
    })
    vi.mocked(requireExhibitor).mockResolvedValue({
      payload,
      user: { ...owner, collection: 'users' },
    })

    const entryLink = `href="/exhibitor/entries/${ownEntry.id}"`
    expect(renderToStaticMarkup(await EntryResultsPage())).not.toContain(entryLink)

    await rateEntry(payload, { ...judge, collection: 'users' }, ownEntry.id, {
      score: 9,
    })

    const results = renderToStaticMarkup(await EntryResultsPage())
    expect(results).toContain(entryLink)
    expect(results).toContain('Score 9/10')
  })
})
