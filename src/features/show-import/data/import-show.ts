import type { Payload, PayloadRequest } from 'payload'

import type { Show } from '@/payload-types'

import { isJudgeCode } from '../spreadsheet/columns'
import {
  judgeFromFile,
  type ShowImportData,
  type ShowImportOptions,
  type ShowImportResult,
} from '../types'
import { importContacts, resolveContacts } from './contacts'

export class ShowImportError extends Error {
  constructor(public readonly problems: string[]) {
    super(problems.join(' '))
  }
}

type Request = Partial<PayloadRequest> | undefined

const isDate = (value: string | undefined) =>
  !!value && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value))

/** Event name shown to staff and exhibitors, e.g. "Sobota 1 – Judge A" or "Sobota 1 – Anna Nováková". */
export const eventName = (session: string, judge: string) => {
  const label = isJudgeCode(judge) ? `Judge ${judge}` : judge
  return `${session} – ${label}`
}

/** Dates are stored like the admin date picker (dayOnly) stores them: noon UTC. */
const storedDate = (date: string) => `${date}T12:00:00.000Z`

function choiceProblems(data: ShowImportData, options: ShowImportOptions) {
  const problems: string[] = []
  if (data.errors.length > 0) {
    problems.push('The spreadsheet has errors. Fix them and upload it again.')
  }
  for (const code of data.judgeCodes) {
    const judge = options.judges[code]
    if (!judge) problems.push(`Choose a judge for code ${code}.`)
    if (judge === judgeFromFile && !data.judgeContacts[code]) {
      problems.push(`Judge ${code} is not in the judges sheet; choose the judge by hand.`)
    }
    if (options.stewards?.[code] === judgeFromFile && !data.judgeContacts[code]?.steward) {
      problems.push(
        `The judges sheet has no steward for judge ${code}; choose the steward by hand.`,
      )
    }
  }
  for (const session of data.sessions) {
    if (!isDate(options.sessionDates[session])) problems.push(`Choose a date for "${session}".`)
  }
  return problems
}

async function checkOptions(
  payload: Payload,
  data: ShowImportData,
  options: ShowImportOptions,
  req?: Request,
) {
  const problems = choiceProblems(data, options)

  const userIds = [
    ...Object.values(options.judges),
    ...Object.values(options.stewards ?? {}),
  ].filter((id): id is number => typeof id === 'number')
  if (userIds.length > 0) {
    const { docs } = await payload.find({
      collection: 'users',
      where: { id: { in: [...new Set(userIds)] } },
      depth: 0,
      pagination: false,
      select: {},
      req,
    })
    const found = new Set(docs.map((user) => user.id))
    for (const id of userIds) {
      if (!found.has(id)) problems.push(`User ${id} does not exist.`)
    }
  }

  if (problems.length > 0) throw new ShowImportError([...new Set(problems)])
}

/** Deletes the events of a show, their entries, and cats that are no longer entered anywhere. */
async function deleteEvents(payload: Payload, eventIds: number[], req?: Request) {
  if (eventIds.length === 0) return

  const { docs: entries } = await payload.find({
    collection: 'cat-event-entries',
    where: { event: { in: eventIds } },
    depth: 0,
    pagination: false,
    req,
  })
  const catIds = [...new Set(entries.map(({ cat }) => (typeof cat === 'number' ? cat : cat.id)))]

  await payload.delete({ collection: 'cat-event-entries', where: { event: { in: eventIds } }, req })
  await payload.delete({ collection: 'events', where: { id: { in: eventIds } }, req })

  if (catIds.length === 0) return
  const { docs: remaining } = await payload.find({
    collection: 'cat-event-entries',
    where: { cat: { in: catIds } },
    depth: 0,
    pagination: false,
    req,
  })
  const stillEntered = new Set(remaining.map(({ cat }) => (typeof cat === 'number' ? cat : cat.id)))
  const orphanCatIds = catIds.filter((id) => !stillEntered.has(id))
  if (orphanCatIds.length > 0) {
    await payload.delete({ collection: 'cats', where: { id: { in: orphanCatIds } }, req })
  }
}

async function ensureJudgingHasNotStarted(payload: Payload, eventIds: number[], req?: Request) {
  if (eventIds.length === 0) return

  const { totalDocs: startedEntries } = await payload.count({
    collection: 'cat-event-entries',
    where: {
      and: [{ event: { in: eventIds } }, { cat_status: { not_equals: 'registered' } }],
    },
    req,
  })
  if (startedEntries > 0) {
    throw new ShowImportError([
      'Judging of this show has already started, so its events cannot be replaced by an import.',
    ])
  }
}

/**
 * Sends new users the password reset email, so they choose their own password.
 * Sent only after the import succeeded; a failed email is logged and does not undo the import.
 */
async function sendPasswordEmails(payload: Payload, userIds: number[], req?: Request) {
  if (userIds.length === 0) return 0
  const { docs } = await payload.find({
    collection: 'users',
    where: { id: { in: userIds } },
    depth: 0,
    pagination: false,
    req,
  })

  let sent = 0
  for (const user of docs) {
    try {
      await payload.forgotPassword({ collection: 'users', data: { email: user.email }, req })
      sent++
    } catch (error) {
      payload.logger.error({
        err: error,
        msg: `Unable to send the password email to ${user.email}.`,
      })
    }
  }
  return sent
}

/** User IDs of the judges, stewards and owners, creating the users that do not exist yet. */
async function resolveUsers(
  payload: Payload,
  data: ShowImportData,
  options: ShowImportOptions,
  createdUserIds: number[],
  req?: Request,
) {
  const fromFile = (choices: ShowImportOptions['stewards']) =>
    data.judgeCodes.filter((code) => choices?.[code] === judgeFromFile)
  const userIds = await resolveContacts(
    payload,
    importContacts(data, fromFile(options.judges), fromFile(options.stewards)),
    createdUserIds,
    req,
  )

  return {
    judge: (code: string) => {
      const judge = options.judges[code]
      return judge === judgeFromFile ? userIds.get(data.judgeContacts[code].email)! : judge
    },
    steward: (code: string) => {
      const steward = options.stewards?.[code]
      return steward === judgeFromFile
        ? userIds.get(data.judgeContacts[code].steward!.email)!
        : (steward ?? undefined)
    },
    owner: (email: string | undefined) => (email ? userIds.get(email) : undefined),
  }
}

type Users = Awaited<ReturnType<typeof resolveUsers>>

async function createCats(
  payload: Payload,
  data: ShowImportData,
  users: Users,
  createdCatIds: number[],
  req?: Request,
) {
  const catIds = new Map<number, number>()
  for (const cat of data.cats) {
    const doc = await payload.create({
      collection: 'cats',
      data: {
        catalog_number: cat.catalogNumber,
        breed: cat.breed,
        color: cat.color,
        sex: cat.sex,
        show_class: cat.showClass,
        wcf_group: cat.wcfGroup,
        category: cat.category,
        name: cat.name,
        birthday: cat.birthday ? storedDate(cat.birthday) : undefined,
        wcf_id: cat.wcfId,
        owner: users.owner(cat.owner?.email),
      },
      depth: 0,
      req,
    })
    createdCatIds.push(doc.id)
    catIds.set(cat.catalogNumber, doc.id)
  }
  return catIds
}

/** One table judging event per session and judge, with the cats in catalog number order. */
async function createEvents(
  payload: Payload,
  show: Pick<Show, 'id'>,
  {
    data,
    options,
    users,
    catIds,
  }: {
    data: ShowImportData
    options: ShowImportOptions
    users: Users
    catIds: Map<number, number>
  },
  createdEventIds: number[],
  req?: Request,
) {
  let entries = 0
  for (const session of data.sessions) {
    for (const code of data.judgeCodes) {
      const cats = data.cats
        .filter((cat) => cat.judges[session] === code)
        .sort((a, b) => a.catalogNumber - b.catalogNumber)
      if (cats.length === 0) continue

      const event = await payload.create({
        collection: 'events',
        data: {
          show: show.id,
          name: eventName(session, code),
          event_type: 'table',
          status: 'planned',
          event_date: storedDate(options.sessionDates[session]),
          judge: users.judge(code),
          steward: users.steward(code),
        },
        depth: 0,
        req,
      })
      createdEventIds.push(event.id)

      for (const [index, cat] of cats.entries()) {
        await payload.create({
          collection: 'cat-event-entries',
          data: {
            cat: catIds.get(cat.catalogNumber)!,
            event: event.id,
            queue_number: index + 1,
            cat_status: 'registered',
          },
          depth: 0,
          req,
        })
        entries++
      }
    }
  }
  return entries
}

/**
 * Creates the cats, table judging events and queue entries of a show from imported data, and
 * the users for judges, stewards and owners that do not exist yet.
 *
 * Events previously imported into the show are replaced, together with their entries and cats.
 * The new data is written first and the old data is deleted only after that succeeds, so a failed
 * import leaves the show as it was. New users are emailed only after the import succeeded.
 */
export async function importShow(
  payload: Payload,
  {
    show,
    data,
    options,
    req,
  }: {
    show: Pick<Show, 'id'>
    data: ShowImportData
    options: ShowImportOptions
    req?: Request
  },
): Promise<ShowImportResult> {
  await checkOptions(payload, data, options, req)

  // Only table judging is imported; ring and BIS events of the show are left alone.
  const { docs: previousEvents } = await payload.find({
    collection: 'events',
    where: { and: [{ show: { equals: show.id } }, { event_type: { equals: 'table' } }] },
    depth: 0,
    pagination: false,
    select: {},
    req,
  })

  const previousEventIds = previousEvents.map((event) => event.id)
  await ensureJudgingHasNotStarted(payload, previousEventIds, req)

  const created = { cats: [] as number[], events: [] as number[], users: [] as number[] }

  try {
    const users = await resolveUsers(payload, data, options, created.users, req)
    const catIds = await createCats(payload, data, users, created.cats, req)
    const entries = await createEvents(
      payload,
      show,
      { data, options, users, catIds },
      created.events,
      req,
    )

    await deleteEvents(payload, previousEventIds, req)
    const invitedUsers = await sendPasswordEmails(payload, created.users, req)

    return {
      cats: created.cats.length,
      events: created.events.length,
      entries,
      createdUsers: created.users.length,
      invitedUsers,
      catsWithOwner: data.cats.filter((cat) => cat.owner).length,
      replacedEvents: previousEvents.length,
    }
  } catch (error) {
    await deleteEvents(payload, created.events, req)
    // Cats created before the first event have no entries yet.
    if (created.cats.length > 0) {
      await payload.delete({ collection: 'cats', where: { id: { in: created.cats } }, req })
    }
    if (created.users.length > 0) {
      await payload.delete({ collection: 'users', where: { id: { in: created.users } } })
    }
    throw error
  }
}
