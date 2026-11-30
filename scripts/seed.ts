import 'dotenv/config'

import { getPayload } from 'payload'
import config from '../src/payload.config.js'
import type { Cat } from '../src/payload-types.js'

const databaseURL = process.env.DATABASE_URL || 'file:./payload.db'

if (process.env.NODE_ENV === 'production' || !databaseURL.startsWith('file:')) {
  throw new Error('The demo seeder only runs against a local SQLite database outside production.')
}

const payload = await getPayload({ config })
try {
  const demoPassword = 'password'

  async function findOrCreateUser(email: string, name: string) {
    const { docs } = await payload.find({
      collection: 'users',
      where: { email: { equals: email } },
      limit: 1,
    })

    if (docs[0]) return docs[0]

    return payload.create({
      collection: 'users',
      data: { email, name, password: demoPassword },
    })
  }

  async function findOrCreateEvent(
    showID: number,
    judgeID: number,
    stewardID: number,
    name: string,
    eventType: 'table' | 'ring' | 'bis',
    eventDate: string,
    eventTime: string,
    status: 'planned' | 'ongoing' | 'finished',
    judgementNumber: number,
  ) {
    const { docs } = await payload.find({
      collection: 'events',
      where: { and: [{ show: { equals: showID } }, { name: { equals: name } }] },
      limit: 1,
    })

    const data = {
      show: showID,
      judge: judgeID,
      steward: stewardID,
      name,
      event_type: eventType,
      event_date: eventDate,
      event_time: eventTime,
      status,
      judgement_number: judgementNumber,
    }

    if (docs[0]) {
      return payload.update({ collection: 'events', id: docs[0].id, data })
    }

    return payload.create({ collection: 'events', data })
  }

  type DemoEntryStatus = 'registered' | 'waiting' | 'called' | 'exhibited' | 'rated' | 'absent'

  type DemoEntryDetails = {
    called_at?: string
    place?: number
    title?: string
    score?: number
    text_rating?: string
  }

  async function findOrCreateEntry(
    eventID: number,
    catID: number,
    queueNumber: number,
    status: DemoEntryStatus,
    details: DemoEntryDetails = {},
  ): Promise<boolean> {
    const { docs } = await payload.find({
      collection: 'cat-event-entries',
      where: {
        and: [{ cat: { equals: catID } }, { event: { equals: eventID } }],
      },
      limit: 1,
    })

    const data = {
      cat: catID,
      event: eventID,
      queue_number: queueNumber,
      cat_status: status,
      called_at: details.called_at ?? null,
      place: details.place ?? null,
      title: details.title ?? null,
      score: details.score ?? null,
      text_rating: details.text_rating ?? null,
    }

    if (docs[0]) {
      await payload.update({ collection: 'cat-event-entries', id: docs[0].id, data })
      return false
    }

    await payload.create({ collection: 'cat-event-entries', data })
    return true
  }

  function dateAfterDays(days: number): string {
    const date = new Date()
    date.setUTCDate(date.getUTCDate() + days)
    return date.toISOString().slice(0, 10)
  }

  const [exhibitor, exhibitorSteward, judge, steward, chiefSteward] = await Promise.all([
    findOrCreateUser('exhibitor@example.test', 'Demo Exhibitor'),
    findOrCreateUser('exhibitor-steward@example.test', 'Demo Exhibitor-Steward'),
    findOrCreateUser('judge@example.test', 'Demo Judge'),
    findOrCreateUser('steward@example.test', 'Demo Steward'),
    findOrCreateUser('chief-steward@example.test', 'Demo Chief Steward'),
  ])

  const showName = 'BESTCAT Demo Show'
  const licenseNumber = 'DEMO-2026-001'
  const { docs: existingShows } = await payload.find({
    collection: 'shows',
    where: {
      and: [{ show_name: { equals: showName } }, { license_number: { equals: licenseNumber } }],
    },
    limit: 1,
  })

  const startDate = dateAfterDays(-2)
  const finishedDate = dateAfterDays(-1)
  const ongoingDate = dateAfterDays(0)
  const firstDayDate = dateAfterDays(1)
  const endDate = dateAfterDays(2)
  const { docs: activeShows } = await payload.find({
    collection: 'shows',
    where: { is_active: { equals: true } },
    limit: 1,
  })

  const show = existingShows[0]
    ? await payload.update({
        collection: 'shows',
        id: existingShows[0].id,
        data: {
          start_date: startDate,
          end_date: endDate,
          date_from: startDate,
          date_to: endDate,
        },
      })
    : await payload.create({
        collection: 'shows',
        data: {
          chief_steward: chiefSteward.id,
          organization: 'BESTCAT Demo Organization',
          show_name: showName,
          start_date: startDate,
          end_date: endDate,
          date_from: startDate,
          date_to: endDate,
          city: 'Bratislava',
          country: 'Slovakia',
          license_number: licenseNumber,
          is_active: activeShows.length === 0,
        },
      })

  const cats: Cat[] = []
  for (const [index, name] of ['Demo Cat One', 'Demo Cat Two', 'Demo Cat Three'].entries()) {
    const wcfID = `DEMO-CAT-${String(index + 1).padStart(3, '0')}`
    const owner = index < 2 ? exhibitorSteward.id : exhibitor.id
    const { docs } = await payload.find({
      collection: 'cats',
      where: { wcf_id: { equals: wcfID } },
      limit: 1,
    })

    const cat =
      (docs[0]
        ? await payload.update({ collection: 'cats', id: docs[0].id, data: { owner } })
        : await payload.create({
            collection: 'cats',
            data: {
              name,
              breed: 'British Shorthair',
              color: 'Blue',
              sex: index === 1 ? 'Male' : 'Female',
              birthday: '2022-05-01',
              owner,
              wcf_id: wcfID,
              catalog_number: index + 1,
              show_class: 'CAC',
              wcf_group: 'Adult',
              category: 3,
            },
          }))

    cats.push(cat)
  }

  const tableEvent = await findOrCreateEvent(
    show.id,
    judge.id,
    steward.id,
    'Demo Table Judging',
    'table',
    `${firstDayDate}T00:00:00.000Z`,
    '10:00',
    'planned',
    1,
  )
  const ringEvent = await findOrCreateEvent(
    show.id,
    judge.id,
    exhibitorSteward.id,
    'Demo Ring',
    'ring',
    `${firstDayDate}T00:00:00.000Z`,
    '13:00',
    'planned',
    2,
  )
  const bisEvent = await findOrCreateEvent(
    show.id,
    judge.id,
    steward.id,
    'Demo Best in Show',
    'bis',
    `${endDate}T00:00:00.000Z`,
    '15:00',
    'planned',
    3,
  )

  const finishedEvent = await findOrCreateEvent(
    show.id,
    judge.id,
    steward.id,
    'Demo Finished Judging',
    'table',
    `${finishedDate}T00:00:00.000Z`,
    '10:00',
    'finished',
    1,
  )
  const finishedRingEvent = await findOrCreateEvent(
    show.id,
    judge.id,
    steward.id,
    'Demo Finished Ring',
    'ring',
    `${finishedDate}T00:00:00.000Z`,
    '12:00',
    'finished',
    2,
  )
  const finishedBisEvent = await findOrCreateEvent(
    show.id,
    judge.id,
    steward.id,
    'Demo Finished Best in Show',
    'bis',
    `${finishedDate}T00:00:00.000Z`,
    '15:00',
    'finished',
    3,
  )
  const ongoingEvent = await findOrCreateEvent(
    show.id,
    judge.id,
    steward.id,
    'Demo Ongoing Ring',
    'ring',
    `${ongoingDate}T00:00:00.000Z`,
    '12:00',
    'ongoing',
    2,
  )
  const ongoingTableEvent = await findOrCreateEvent(
    show.id,
    judge.id,
    steward.id,
    'Demo Ongoing Table',
    'table',
    `${ongoingDate}T00:00:00.000Z`,
    '10:00',
    'ongoing',
    1,
  )
  const ongoingBisEvent = await findOrCreateEvent(
    show.id,
    judge.id,
    steward.id,
    'Demo Ongoing Best in Show',
    'bis',
    `${ongoingDate}T00:00:00.000Z`,
    '15:00',
    'ongoing',
    3,
  )

  let createdEntries = 0
  const events = [
    tableEvent,
    ringEvent,
    bisEvent,
    finishedEvent,
    finishedRingEvent,
    finishedBisEvent,
    ongoingEvent,
    ongoingTableEvent,
    ongoingBisEvent,
  ]
  for (const event of events) {
    for (const cat of cats) {
      if (await findOrCreateEntry(event.id, cat.id, cat.catalog_number, 'registered')) {
        createdEntries += 1
      }
    }
  }

  const statusEntries: {
    eventID: number
    catID: number
    queueNumber: number
    status: DemoEntryStatus
    details?: DemoEntryDetails
  }[] = [
    ...[finishedEvent, finishedRingEvent, finishedBisEvent].flatMap((event) => [
      {
        eventID: event.id,
        catID: cats[0].id,
        queueNumber: cats[0].catalog_number,
        status: 'rated' as const,
        details: {
          called_at: `${finishedDate}T10:15:00.000Z`,
          place: 1,
          title: 'Excellent',
          score: 9.5,
          text_rating: 'Excellent condition and temperament.',
        },
      },
      {
        eventID: event.id,
        catID: cats[1].id,
        queueNumber: cats[1].catalog_number,
        status: 'absent' as const,
      },
      {
        eventID: event.id,
        catID: cats[2].id,
        queueNumber: cats[2].catalog_number,
        status: 'exhibited' as const,
        details: { called_at: `${finishedDate}T10:20:00.000Z` },
      },
    ]),
    ...[ongoingEvent, ongoingTableEvent, ongoingBisEvent].flatMap((event) => [
      {
        eventID: event.id,
        catID: cats[0].id,
        queueNumber: cats[0].catalog_number,
        status: 'called' as const,
        details: { called_at: `${ongoingDate}T12:15:00.000Z` },
      },
      {
        eventID: event.id,
        catID: cats[1].id,
        queueNumber: cats[1].catalog_number,
        status: 'waiting' as const,
      },
      {
        eventID: event.id,
        catID: cats[2].id,
        queueNumber: cats[2].catalog_number,
        status: 'registered' as const,
      },
    ]),
  ]

  for (const entry of statusEntries) {
    if (
      await findOrCreateEntry(
        entry.eventID,
        entry.catID,
        entry.queueNumber,
        entry.status,
        entry.details,
      )
    ) {
      createdEntries += 1
    }
  }

  console.info(
    `Seed complete: 5 demo users, ${showName}, ${cats.length} cats, ${events.length} events, ${createdEntries} new entries.`,
  )
  console.info(
    'Demo events cover table, ring and Best in Show for planned, ongoing and finished; entries cover all six statuses.',
  )
  console.info(`Demo user passwords: ${demoPassword}`)
  if (!show.is_active) {
    console.info('The demo show was left inactive because another show is already active.')
  }
} finally {
  await payload.destroy()
}
