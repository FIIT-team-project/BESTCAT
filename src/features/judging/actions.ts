'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { ValidationError } from 'payload'

import { requireJudge } from '@/shared/access/judge'

import { JudgingEntryError, rateEntry } from './data/rating'

const getId = (data: FormData, name: string) => {
  const value = Number(data.get(name))
  return Number.isInteger(value) && value > 0 ? value : null
}

const getOptionalNumber = (data: FormData, name: string) => {
  const value = data.get(name)
  if (typeof value !== 'string' || value.trim() === '') return null
  const number = Number(value)
  return Number.isFinite(number) ? number : NaN
}

const getText = (data: FormData, name: string) => {
  const value = data.get(name)
  return typeof value === 'string' && value.trim() !== '' ? value.trim() : null
}

type RatingState = { error?: string }

export async function rateAction(_state: RatingState, data: FormData): Promise<RatingState> {
  const entryId = getId(data, 'entryId')
  const eventId = getId(data, 'eventId')
  if (!entryId || !eventId) return { error: 'This cat could not be found.' }
  const { payload, user } = await requireJudge(eventId)

  const score = getOptionalNumber(data, 'score')
  const place = getOptionalNumber(data, 'place')
  if (Number.isNaN(score) || Number.isNaN(place)) return { error: 'Enter numbers only.' }

  try {
    await rateEntry(payload, user, eventId, entryId, {
      title: getText(data, 'title'),
      score,
      place,
    })
  } catch (error) {
    if (error instanceof JudgingEntryError) return { error: error.message }
    if (error instanceof ValidationError) {
      return { error: error.data.errors[0]?.message || 'Check the rating values.' }
    }
    throw error
  }

  const queuePath = `/staff/events/${eventId}/judging-queue`
  revalidatePath(queuePath)
  revalidatePath('/calling-board')
  redirect(queuePath)
}
