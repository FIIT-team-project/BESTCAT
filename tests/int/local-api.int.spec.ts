// @vitest-environment node

import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import {
  createLocalReq,
  AuthenticationError,
  Forbidden,
  getAccessResults,
  getPayload,
  handleEndpoints,
  type Payload,
  registerFirstUserOperation,
} from 'payload'
import config from '@/payload.config'
import type { Admin, Show, User } from '@/payload-types'
import { withAdminREST } from '@/collections/access/with-admin-rest'

import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

describe('Local API', () => {
  let payload: Payload
  let databaseDir: string
  let admin: Admin
  let user: User
  let staff: User

  const showData = {
    show_name: 'Test show',
    organization: 'Test organization',
    city: 'Bratislava',
    country: 'Slovakia',
    license_number: 'L#244205',
    start_date: '2026-12-28',
    end_date: '2026-12-29',
  }

  const createShow = (
    data: Partial<Pick<Show, 'show_name' | 'is_active' | 'start_date' | 'end_date'>> = {},
  ) =>
    payload.create({
      collection: 'shows',
      data: { ...showData, chief_steward: staff.id, is_active: false, ...data },
    })

  beforeAll(async () => {
    databaseDir = await mkdtemp(path.join(tmpdir(), 'bestcat-api-'))
    const payloadConfig = await config
    payload = await getPayload({
      key: databaseDir,
      disableOnInit: true,
      config: {
        ...payloadConfig,
        secret: 'integration-test-secret',
        db: {
          ...payloadConfig.db,
          init: (args) => ({
            ...payloadConfig.db.init(args),
            clientConfig: { url: `file:${path.join(databaseDir, 'payload.db')}` },
          }),
        },
      },
    })

    const firstAdmin = await registerFirstUserOperation<'admins'>({
      collection: payload.collections.admins,
      data: { email: 'admin@example.com', password: 'test-password' },
      req: await createLocalReq({}, payload),
    })
    if (!firstAdmin.user) throw new Error('First admin registration did not return an account.')
    admin = firstAdmin.user

    user = await payload.create({
      collection: 'users',
      data: {
        email: 'user@example.com',
        password: 'test-password',
        name: 'Test owner',
        phone_number: '+421900123456',
      },
    })
    staff = await payload.create({
      collection: 'users',
      data: {
        email: 'staff@example.com',
        password: 'test-password',
        name: 'Test judge',
        roles: ['judge', 'chief-steward'],
      },
    })
  })

  beforeEach(async () => {
    await payload.delete({ collection: 'shows', where: {} })
  })

  afterAll(async () => {
    await payload?.destroy()
    if (databaseDir) await rm(databaseDir, { recursive: true, force: true })
  })

  it('authenticates admins and users through separate collections', async () => {
    const { user: loggedInAdmin } = await payload.login({
      collection: 'admins',
      data: { email: admin.email, password: 'test-password' },
    })
    const { user: loggedInUser } = await payload.login({
      collection: 'users',
      data: { email: user.email, password: 'test-password' },
    })
    expect(loggedInAdmin?.collection).toBe('admins')
    expect(loggedInUser).toMatchObject({
      collection: 'users',
      name: 'Test owner',
      phone_number: '+421900123456',
    })

    await expect(
      payload.login({
        collection: 'admins',
        data: { email: user.email, password: 'test-password' },
      }),
    ).rejects.toBeInstanceOf(AuthenticationError)
    await expect(
      payload.login({
        collection: 'users',
        data: { email: admin.email, password: 'test-password' },
      }),
    ).rejects.toBeInstanceOf(AuthenticationError)
  })

  it('restricts the admin panel and admin account operations to admins', async () => {
    const adminAccess = await getAccessResults({
      req: await createLocalReq({ user: admin }, payload),
    })
    const userAccess = await getAccessResults({
      req: await createLocalReq({ user }, payload),
    })
    const anonymousAccess = await getAccessResults({ req: await createLocalReq({}, payload) })

    expect(adminAccess.canAccessAdmin).toBe(true)
    expect(userAccess.canAccessAdmin).toBeFalsy()
    expect(anonymousAccess.canAccessAdmin).toBeFalsy()

    for (const identity of [null, user]) {
      await expect(
        payload.create({
          collection: 'admins',
          data: { email: 'unauthorized@example.com', password: 'test-password' },
          user: identity,
          overrideAccess: false,
        }),
      ).rejects.toBeInstanceOf(Forbidden)
      await expect(
        payload.find({ collection: 'admins', user: identity, overrideAccess: false }),
      ).rejects.toBeInstanceOf(Forbidden)
      await expect(
        payload.update({
          collection: 'admins',
          id: admin.id,
          data: { email: 'unauthorized@example.com' },
          user: identity,
          overrideAccess: false,
        }),
      ).rejects.toBeInstanceOf(Forbidden)
      await expect(
        payload.delete({
          collection: 'admins',
          id: admin.id,
          user: identity,
          overrideAccess: false,
        }),
      ).rejects.toBeInstanceOf(Forbidden)
    }

    expect(userAccess.collections?.admins?.unlock).toBeFalsy()
    expect(anonymousAccess.collections?.admins?.unlock).toBeFalsy()
  })

  it('allows admins to manage admin accounts with only email and password', async () => {
    const created = await payload.create({
      collection: 'admins',
      data: { email: 'second-admin@example.com', password: 'test-password' },
      user: admin,
      overrideAccess: false,
    })
    const readable = await payload.findByID({
      collection: 'admins',
      id: created.id,
      user: admin,
      overrideAccess: false,
    })
    expect(readable.email).toBe('second-admin@example.com')

    const updated = await payload.update({
      collection: 'admins',
      id: created.id,
      data: { email: 'updated-admin@example.com' },
      user: admin,
      overrideAccess: false,
    })
    expect(updated.email).toBe('updated-admin@example.com')

    await payload.delete({
      collection: 'admins',
      id: created.id,
      user: admin,
      overrideAccess: false,
    })

    const remaining = await payload.count({
      collection: 'admins',
      where: { id: { equals: created.id } },
    })
    expect(remaining.totalDocs).toBe(0)
  })

  it('lets the chief steward update show details and reserves account management for admins', async () => {
    const show = await createShow()
    const update = (data: Partial<Show>) =>
      payload.update({
        collection: 'shows',
        id: show.id,
        data,
        user: staff,
        overrideAccess: false,
      })
    await expect(update({ show_name: 'Managed show' })).resolves.toMatchObject({
      show_name: 'Managed show',
    })
    await expect(update({ chief_steward: user.id })).rejects.toThrow()
    await expect(update({ is_active: true })).rejects.toThrow()
    await expect(
      payload.delete({ collection: 'shows', id: show.id, user: staff, overrideAccess: false }),
    ).rejects.toThrow()
    await expect(
      payload.update({
        collection: 'users',
        id: user.id,
        data: { roles: ['chief-steward'] },
        user: staff,
        overrideAccess: false,
      }),
    ).rejects.toThrow()
    await expect(
      payload.update({
        collection: 'users',
        id: staff.id,
        data: { name: 'Not allowed' },
        user,
        overrideAccess: false,
      }),
    ).rejects.toThrow()
  })

  it('prevents a chief steward from moving events or entries to another show', async () => {
    const show = await createShow()
    const otherShow = await payload.create({
      collection: 'shows',
      data: { ...showData, chief_steward: user.id, is_active: false },
    })
    const makeEvent = (showId: number) =>
      payload.create({
        collection: 'events',
        data: {
          show: showId,
          judge: staff.id,
          name: 'Table',
          event_type: 'table',
          event_date: '2026-12-28',
          status: 'planned',
        },
      })
    const event = await makeEvent(show.id)
    const otherEvent = await makeEvent(otherShow.id)
    const cat = await payload.create({
      collection: 'cats',
      data: { breed: 'Test', color: 'Black', sex: 'female', catalog_number: 1 },
    })
    const entry = await payload.create({
      collection: 'cat-event-entries',
      data: { cat: cat.id, event: event.id, queue_number: 1, cat_status: 'registered' },
    })
    await expect(
      payload.update({
        collection: 'events',
        id: event.id,
        data: { show: otherShow.id },
        user: staff,
        overrideAccess: false,
      }),
    ).rejects.toThrow()
    await expect(
      payload.update({
        collection: 'cat-event-entries',
        id: entry.id,
        data: { event: otherEvent.id },
        user: staff,
        overrideAccess: false,
      }),
    ).rejects.toThrow()
  })

  it('rejects first-admin registration once an admin already exists', async () => {
    await expect(
      registerFirstUserOperation({
        collection: payload.collections.admins,
        data: { email: 'unauthorized@example.com', password: 'test-password' },
        req: await createLocalReq({}, payload),
      }),
    ).rejects.toBeInstanceOf(Forbidden)
  })

  it('resets an admin password through public REST endpoints while retaining request throttling', async () => {
    const resetAdmin = await payload.create({
      collection: 'admins',
      data: { email: 'reset-admin@example.com', password: 'old-password' },
    })
    const sendEmail = vi.spyOn(payload.email, 'sendEmail').mockResolvedValue(undefined)
    const handler = withAdminREST((request) =>
      handleEndpoints({
        config: payload.config,
        payloadInstanceCacheKey: databaseDir,
        request,
      }),
    )
    const post = (action: string, data: Record<string, string>) =>
      handler(
        new Request(`http://localhost:3000/api/admins/${action}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', host: 'localhost:3000' },
          body: JSON.stringify(data),
        }),
        { params: Promise.resolve({ slug: ['admins', action] }) },
      )

    try {
      const requested = await post('forgot-password', { email: resetAdmin.email })
      expect(requested.status, await requested.text()).toBe(200)
      expect(sendEmail).toHaveBeenCalledExactlyOnceWith(
        expect.objectContaining({ to: resetAdmin.email, html: expect.any(String) }),
      )

      const html = String(sendEmail.mock.calls[0][0].html)
      const resetLink = html.match(/href="([^"]+)"/)?.[1]
      expect(resetLink).toBeTruthy()
      const token = new URL(resetLink!, 'http://localhost:3000').pathname.split('/').pop()!

      const repeated = await post('forgot-password', { email: resetAdmin.email })
      expect(repeated.status).toBe(200)
      expect(sendEmail).toHaveBeenCalledTimes(1)

      const reset = await post('reset-password', { token, password: 'new-password' })
      expect(reset.status, await reset.text()).toBe(200)

      const oldLogin = await post('login', { email: resetAdmin.email, password: 'old-password' })
      expect(oldLogin.status).toBe(401)

      const newLogin = await post('login', { email: resetAdmin.email, password: 'new-password' })
      expect(newLogin.status).toBe(200)
      expect(await newLogin.json()).toMatchObject({
        user: { id: resetAdmin.id, collection: 'admins' },
      })

      const reused = await post('reset-password', { token, password: 'another-password' })
      expect(reused.status).toBe(403)
    } finally {
      sendEmail.mockRestore()
      await payload.delete({ collection: 'admins', id: resetAdmin.id })
    }
  })

  it('allows multiple inactive shows and one active show', async () => {
    const inactive = await createShow()
    await createShow()
    const active = await createShow({ is_active: true })

    expect(inactive.is_active).toBe(false)
    expect(active.is_active).toBe(true)

    // Saving the active show again must exclude itself from the uniqueness check.
    const updated = await payload.update({
      collection: 'shows',
      id: active.id,
      data: { show_name: 'Updated active show', is_active: true },
    })
    expect(updated.is_active).toBe(true)
  })

  it('requires dates for new shows and checks the range on partial updates', async () => {
    await expect(createShow({ start_date: null, end_date: null })).rejects.toMatchObject({
      data: {
        errors: [
          expect.objectContaining({ path: 'start_date' }),
          expect.objectContaining({ path: 'end_date' }),
        ],
      },
    })

    const show = await createShow()
    await expect(
      payload.update({ collection: 'shows', id: show.id, data: { end_date: '2026-12-27' } }),
    ).rejects.toMatchObject({
      data: { errors: [expect.objectContaining({ path: 'end_date' })] },
    })
  })

  it('rejects a second active show on both create and update', async () => {
    await createShow({ is_active: true })
    const inactive = await createShow()

    const activeStatusError = {
      data: {
        errors: expect.arrayContaining([expect.objectContaining({ path: 'is_active' })]),
      },
    }
    await expect(createShow({ is_active: true })).rejects.toMatchObject(activeStatusError)
    await expect(
      payload.update({ collection: 'shows', id: inactive.id, data: { is_active: true } }),
    ).rejects.toMatchObject(activeStatusError)

    const { totalDocs } = await payload.count({
      collection: 'shows',
      where: { is_active: { equals: true } },
    })
    expect(totalDocs).toBe(1)
  })

  it('allows switching the active show after deactivation', async () => {
    const active = await createShow({ is_active: true })
    const next = await createShow()

    await payload.update({ collection: 'shows', id: active.id, data: { is_active: false } })
    await payload.update({ collection: 'shows', id: next.id, data: { is_active: true } })

    const result = await payload.find({
      collection: 'shows',
      where: { is_active: { equals: true } },
    })
    expect(result.docs.map(({ id }) => id)).toEqual([next.id])
  })
})
