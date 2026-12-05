import 'server-only'

import { headers } from 'next/headers.js'
import { cache } from 'react'

import { getPayloadClient } from '@/shared/data/get-payload-client'

export const getSession = cache(async () => {
  const payload = await getPayloadClient()
  const { user } = await payload.auth({ headers: await headers() })
  return { payload, user: user?.collection === 'users' ? user : null }
})
