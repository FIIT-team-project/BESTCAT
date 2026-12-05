import 'server-only'

import type { Payload } from 'payload'
import { cache } from 'react'

import type { User } from '@/payload-types'

export const isExhibitor = cache(async (payload: Payload, user: User) => {
  const { totalDocs } = await payload.count({
    collection: 'cats',
    user,
    overrideAccess: false,
    where: { owner: { equals: user.id } },
  })

  return totalDocs > 0
})
