import type { Access, AccessResult, Where } from 'payload'

import type { CatEventEntry } from '@/payload-types'
import { isAdmin } from '@/shared/access/is-admin'

const assignedStaff = (userId: number): Where[] => [
  { 'event.judge': { equals: userId } },
  { 'event.steward': { equals: userId } },
]

export const readCatEventEntry: Access = ({ req }) => {
  if (isAdmin({ req })) return true
  const { user } = req
  if (user?.collection !== 'users') return false

  return { or: [...assignedStaff(user.id), { 'cat.owner': { equals: user.id } }] }
}

export const updateCatEventEntry: Access<CatEventEntry> = ({ req, data }): AccessResult => {
  if (isAdmin({ req })) return true
  const { user } = req
  if (user?.collection !== 'users') return false

  if (data && ['cat', 'event', 'queue_number'].some((field) => Object.hasOwn(data, field))) {
    return false
  }
  const writesRating =
    data &&
    (data.cat_status === 'rated' ||
      ['score', 'place', 'title'].some((field) => Object.hasOwn(data, field)))

  if (writesRating) return { 'event.judge': { equals: user.id } }
  return { or: assignedStaff(user.id) }
}
