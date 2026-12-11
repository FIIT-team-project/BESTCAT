import { test, expect } from '@playwright/test'
import { randomUUID } from 'node:crypto'
import { getPayload, type Payload } from 'payload'
import config from '../../src/payload.config'
import type { Event } from '../../src/payload-types'

const serverURL = 'http://localhost:3000'

test('toggles password visibility and preserves credentials after a failed login', async ({
  page,
}) => {
  await page.goto(`${serverURL}/login`)
  const email = `unknown-${randomUUID()}@example.com`
  const password = 'incorrect-password'
  const emailField = page.getByLabel('Email', { exact: true })
  const passwordField = page.getByLabel('Password', { exact: true })
  const showPassword = page.getByRole('button', { name: 'Show password', exact: true })
  await emailField.fill(email)
  await passwordField.fill(password)
  await expect(passwordField).toHaveAttribute('type', 'password')

  await showPassword.click()
  await expect(passwordField).toHaveAttribute('type', 'text')
  await expect(passwordField).toHaveAttribute('autocapitalize', 'none')
  await expect(passwordField).toHaveAttribute('autocorrect', 'off')
  await expect(passwordField).toHaveAttribute('spellcheck', 'false')
  await expect(passwordField).toHaveValue(password)
  await page.getByRole('button', { name: 'Hide password', exact: true }).click()
  await expect(passwordField).toHaveAttribute('type', 'password')

  await showPassword.click()
  await page.getByRole('button', { name: 'Log in', exact: true }).click()
  await expect(page.getByRole('main').getByRole('alert')).toContainText('Unable to log in')
  await expect(emailField).toHaveValue(email)
  await expect(passwordField).toHaveAttribute('type', 'password')
  await expect(passwordField).toHaveValue(password)
})

test.describe('Regular user pages', () => {
  let payload: Payload
  let userID: number
  const email = `e2e-user-auth-${randomUUID()}@example.com`
  const password = 'test-user-password'

  test.beforeAll(async () => {
    payload = await getPayload({ config, key: 'e2e-user-auth' })
    const user = await payload.create({
      collection: 'users',
      data: { email, password, name: 'Login test user' },
    })
    userID = user.id
  })

  test.afterAll(async () => {
    try {
      if (userID) await payload.delete({ collection: 'users', id: userID })
    } finally {
      await payload?.destroy()
    }
  })

  test('restores the session and logs out only after confirmation', async ({ page }) => {
    test.slow()
    await page.goto(`${serverURL}/login`)
    await page.getByLabel('Email', { exact: true }).fill(email)
    await page.getByLabel('Password', { exact: true }).fill('incorrect-password')
    await page.getByRole('button', { name: 'Log in', exact: true }).click()
    await expect(page.getByRole('main').getByRole('alert')).toContainText('Unable to log in')

    await page.getByLabel('Email', { exact: true }).fill(email)
    await page.getByLabel('Password', { exact: true }).fill(password)
    await page.getByRole('button', { name: 'Log in', exact: true }).click()
    await expect(page).toHaveURL(`${serverURL}/calling-board`)

    await page.goto(`${serverURL}/login`)
    await expect(page).toHaveURL(`${serverURL}/calling-board`)
    const accountMenu = page.getByRole('button', { name: 'Login test user', exact: true })
    await expect(accountMenu.getByText('L', { exact: true })).toBeVisible()
    const logoutOption = page.getByRole('menuitem', { name: 'Log out', exact: true })
    const confirmation = page.getByRole('alertdialog', { name: 'Log out' })

    await accountMenu.click()
    await logoutOption.click()
    await expect(confirmation).toBeVisible()
    await confirmation.getByRole('button', { name: 'Cancel', exact: true }).click()
    await expect(confirmation).toBeHidden()
    await expect(accountMenu).toBeFocused()
    await expect(page).toHaveURL(`${serverURL}/calling-board`)
    await page.reload()
    await expect(
      page
        .getByRole('navigation', { name: 'Main' })
        .getByRole('link', { name: 'Show', exact: true }),
    ).toHaveAttribute('aria-current', 'page')

    await accountMenu.click()
    await logoutOption.click()
    await confirmation.getByRole('button', { name: 'Log out', exact: true }).click()
    await expect(page).toHaveURL(`${serverURL}/login`)
    await page.goto(serverURL)
    await expect(page.getByRole('link', { name: 'Log in', exact: true })).toBeVisible()
  })

  test('shows the public schedule and opens assigned staff events', async ({ page }) => {
    test.slow()
    const staff = await payload.create({
      collection: 'users',
      data: {
        email: `e2e-staff-${randomUUID()}@example.com`,
        password,
        name: 'Schedule staff',
        roles: ['judge', 'steward', 'chief-steward'],
      },
    })
    const showIds: number[] = []
    const createShow = async (name: string, active: boolean) => {
      const show = await payload.create({
        collection: 'shows',
        data: {
          show_name: name,
          chief_steward: staff.id,
          organization: 'WCF',
          city: 'Bratislava',
          country: 'Slovakia',
          license_number: 'L#244205',
          start_date: '2026-12-28',
          end_date: '2026-12-29',
          is_active: active,
        },
      })
      showIds.push(show.id)
      return show.id
    }
    const createEvent = (
      show: number,
      data: Pick<Event, 'name' | 'event_date' | 'event_time' | 'event_type' | 'status'>,
      judge = staff.id,
    ) =>
      payload.create({
        collection: 'events',
        data: { show, judge, steward: staff.id, ...data },
      })

    try {
      const activeShow = await createShow('Winter Cat Show', true)
      const oldShow = await createShow('Old Cat Show', false)
      const afternoon = await createEvent(activeShow, {
        name: 'Afternoon ring',
        event_date: '2026-12-28',
        event_time: '14:00',
        event_type: 'ring',
        status: 'ongoing',
      })
      await createEvent(activeShow, {
        name: 'Best in Show',
        event_date: '2026-12-29',
        event_type: 'bis',
        status: 'planned',
      })
      const morning = await createEvent(activeShow, {
        name: 'Morning judging',
        event_date: '2026-12-28',
        event_time: '09:00',
        event_type: 'table',
        status: 'finished',
      })
      await createEvent(
        oldShow,
        {
          name: 'Old judging',
          event_date: '2026-12-28',
          event_time: '08:00',
          event_type: 'table',
          status: 'finished',
        },
        userID,
      )

      await page.goto(`${serverURL}/schedule`)
      await expect(page.getByRole('banner')).toContainText('Winter Cat Show')
      const navigation = page.getByRole('navigation', { name: 'Main' })
      const showLink = navigation.getByRole('link', { name: 'Show', exact: true })
      await expect(showLink).toHaveAttribute('aria-current', 'location')
      await expect(page.getByRole('heading', { level: 2 })).toHaveText([
        'Ongoing',
        'Upcoming',
        'Finished',
      ])
      const ongoing = page.getByRole('region', { name: 'Ongoing' })
      const upcoming = page.getByRole('region', { name: 'Upcoming' })
      const finished = page.getByRole('region', { name: 'Finished' })
      await expect(ongoing.getByRole('heading', { level: 3 })).toHaveText(['Afternoon ring'])
      await expect(upcoming.getByRole('heading', { level: 3 })).toHaveText(['Best in Show'])
      await expect(finished.getByRole('heading', { level: 3 })).toHaveText(['Morning judging'])
      await expect(ongoing.getByText('14:00', { exact: true })).toBeVisible()
      await expect(upcoming).toContainText('Time to be announced')

      await page.getByRole('link', { name: 'Log in', exact: true }).click()
      await page.getByLabel('Email', { exact: true }).fill(email)
      await page.getByLabel('Password', { exact: true }).fill(password)
      await page.getByRole('button', { name: 'Log in' }).click()
      await expect(page).toHaveURL(`${serverURL}/calling-board`)

      await payload.update({
        collection: 'users',
        id: userID,
        data: { roles: ['judge', 'steward'] },
      })
      await page.goto(`${serverURL}/login`)
      await expect(page).toHaveURL(`${serverURL}/staff`)
      await expect(page.getByText('No staff events available.')).toBeVisible()

      await payload.update({
        collection: 'events',
        id: afternoon.id,
        data: { judge: userID },
      })
      await payload.update({
        collection: 'events',
        id: morning.id,
        data: { steward: userID },
      })
      await page.goto(`${serverURL}/login`)
      await expect(page).toHaveURL(`${serverURL}/staff`)
      const staffLink = navigation.getByRole('link', { name: 'My Events', exact: true })
      await expect(staffLink).toHaveAttribute('aria-current', 'page')
      await expect(page.getByRole('heading', { level: 1 })).toHaveText('My Events')
      await expect(page.getByRole('heading', { level: 3 })).toHaveText([
        'Afternoon ring',
        'Morning judging',
      ])
      await page.getByRole('link', { name: 'Open queue for Afternoon ring' }).click()
      const queueURL = `${serverURL}/staff/events/${afternoon.id}/judging-queue`
      await expect(page).toHaveURL(queueURL, { timeout: 30_000 })
      await expect(page.getByRole('heading', { name: 'Afternoon ring' })).toBeVisible()
      await expect(staffLink).toHaveAttribute('aria-current', 'location')
    } finally {
      await payload.update({ collection: 'users', id: userID, data: { roles: [] } })
      if (showIds.length) {
        await payload.delete({ collection: 'events', where: { show: { in: showIds } } })
        await payload.delete({ collection: 'shows', where: { id: { in: showIds } } })
      }
      await payload.delete({ collection: 'users', id: staff.id })
    }
  })

  test('offers password recovery and accepts a valid reset link', async ({ page }) => {
    test.slow()
    await page.goto(`${serverURL}/login`)
    await page.getByRole('link', { name: 'Forgot your password?' }).click()
    await expect(page).toHaveURL(`${serverURL}/forgot-password`)
    await page.getByLabel('Email', { exact: true }).fill(`unknown-${randomUUID()}@example.com`)
    await page.getByRole('button', { name: 'Send reset email' }).click()
    await expect(page.getByRole('status')).toContainText(
      'A password reset link has been sent to your email.',
    )

    const token = await payload.forgotPassword({
      collection: 'users',
      data: { email },
      disableEmail: true,
    })
    const resetURL = `${serverURL}/reset-password?token=${token}`
    await page.goto(resetURL)
    await page.getByLabel('New password', { exact: true }).fill('updated-user-password')
    await page.getByLabel('Confirm password', { exact: true }).fill('mismatch')
    await page.getByRole('button', { name: 'Reset password', exact: true }).click()
    await expect(page.getByRole('main').getByRole('alert')).toHaveText('Passwords do not match.')

    await page.getByLabel('New password', { exact: true }).fill('updated-user-password')
    await page.getByLabel('Confirm password', { exact: true }).fill('updated-user-password')
    await page.getByRole('button', { name: 'Reset password', exact: true }).click()
    await expect(page).toHaveURL(`${serverURL}/calling-board`)
    await expect(page.getByRole('navigation', { name: 'Show views' })).toBeVisible()

    await page.goto(resetURL)
    await page.getByLabel('New password', { exact: true }).fill('updated-user-password')
    await page.getByLabel('Confirm password', { exact: true }).fill('updated-user-password')
    await page.getByRole('button', { name: 'Reset password', exact: true }).click()
    await expect(page.getByRole('main').getByRole('alert')).toContainText('invalid or expired')
  })
})
