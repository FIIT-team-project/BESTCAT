import 'server-only'

import type { Payload } from 'payload'
import { cache } from 'react'

// Read only the active show's display fields for public views and navigation.
export const findActiveShow = cache(async (payload: Payload) => {
  const { docs } = await payload.find({
    collection: 'shows',
    overrideAccess: true,
    depth: 0,
    limit: 1,
    select: { show_name: true },
    where: { is_active: { equals: true } },
  })

  return docs[0]
})
