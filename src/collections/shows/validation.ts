import {
  type CheckboxFieldValidation,
  type CollectionBeforeValidateHook,
  ValidationError,
  validations,
} from 'payload'

import type { Show } from '@/payload-types'

const millisecondsPerDay = 24 * 60 * 60 * 1000

export const validateShowDates: CollectionBeforeValidateHook<Show> = ({
  data,
  operation,
  originalDoc,
}) => {
  const start = data?.start_date === undefined ? originalDoc?.start_date : data.start_date
  const end = data?.end_date === undefined ? originalDoc?.end_date : data.end_date

  // Existing shows with no dates can be edited before their dates are known.
  if (
    operation === 'update' &&
    !start &&
    !end &&
    !originalDoc?.start_date &&
    !originalDoc?.end_date
  ) {
    return data
  }

  const errors = []
  if (!start) errors.push({ path: 'start_date', message: 'Enter the start date.' })
  if (!end) errors.push({ path: 'end_date', message: 'Enter the end date.' })
  if (
    start &&
    end &&
    Math.floor(Date.parse(start) / millisecondsPerDay) >
      Math.floor(Date.parse(end) / millisecondsPerDay)
  ) {
    errors.push({
      path: 'end_date',
      message: 'The end date must be on or after the start date.',
    })
  }
  if (errors.length) throw new ValidationError({ errors })

  return data
}

export const validateActiveShow: CheckboxFieldValidation = async (value, options) => {
  const result = await validations.checkbox(value, options)
  if (result !== true) return result
  if (!value) return true

  const { id, req } = options
  const { totalDocs } = await req.payload.count({
    collection: 'shows',
    where: {
      and: [{ is_active: { equals: true } }, ...(id == null ? [] : [{ id: { not_equals: id } }])],
    },
    // This is a global invariant, including shows the caller cannot read.
    overrideAccess: true,
    req,
  })

  return totalDocs === 0 || 'Another show is already active. Deactivate it first.'
}
