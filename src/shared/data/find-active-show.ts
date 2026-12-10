import 'server-only'

import type { Payload } from 'payload'
import { cache } from 'react'

export const findActiveShow = cache(async (payload: Payload) => {
  const { docs } = await payload.find({
    collection: 'shows',
    overrideAccess: true,
    depth: 0,
    limit: 1,
    select: { show_name: true },
    where: { is_active: { equals: true } },
  })

  const [show] = docs
  if (show) return { id: show.id, show_name: show.show_name }
})
