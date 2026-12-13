import 'server-only'

import { redirect } from 'next/navigation'
import type { Payload } from 'payload'
import { cache } from 'react'

import type { User } from '@/payload-types'

import { requireUser } from './require-user'

export const isExhibitor = cache(async (payload: Payload, user: User) => {
  const { totalDocs } = await payload.count({
    collection: 'cats',
    user,
    overrideAccess: false,
    where: { owner: { equals: user.id } },
  })

  return totalDocs > 0
})

export async function requireExhibitor() {
  const { payload, user } = await requireUser()
  if (!(await isExhibitor(payload, user))) redirect('/')

  return { payload, user }
}
