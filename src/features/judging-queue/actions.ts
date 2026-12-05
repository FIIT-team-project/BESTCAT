'use server'

import { revalidatePath } from 'next/cache'

import { requireJudgingQueue } from '@/shared/access/judging-queue'

import { QueueEntryError, callEntry, markEntryAbsent, revertEntry } from './data/queue'

const getId = (data: FormData, name: string) => {
  const value = Number(data.get(name))
  return Number.isInteger(value) && value > 0 ? value : null
}

type QueueAction = typeof callEntry

/** Runs a queue change and refreshes the queue. Stale clicks (e.g. two stewards) are ignored. */
async function changeQueue(action: QueueAction, data: FormData) {
  const entryId = getId(data, 'entryId')
  const eventId = getId(data, 'eventId')
  if (!entryId || !eventId) return
  const { payload, user } = await requireJudgingQueue(eventId)

  try {
    await action(payload, user, eventId, entryId)
  } catch (error) {
    if (!(error instanceof QueueEntryError)) throw error
    payload.logger.warn({ msg: error.message, entryId })
  }

  revalidatePath(`/staff/events/${eventId}/judging-queue`)
  revalidatePath('/calling-board')
}

export async function callAction(data: FormData) {
  await changeQueue(callEntry, data)
}

export async function revertAction(data: FormData) {
  await changeQueue(revertEntry, data)
}

export async function absentAction(data: FormData) {
  await changeQueue(markEntryAbsent, data)
}
