import { notFound } from 'next/navigation'

import type { CatEventEntry } from '@/payload-types'
import { requireUser } from '@/shared/access/require-user'

import { findExhibitorEntry } from '../data/exhibitor-entries'

export async function requireEntryOwner(entryId: CatEventEntry['id']) {
  const { payload, user } = await requireUser()
  const entry = await findExhibitorEntry(payload, user, entryId)
  if (!entry) notFound()

  return entry
}
