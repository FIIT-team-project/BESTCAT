import type { Metadata } from 'next'
import { notFound } from 'next/navigation'

import { EntryDetailView } from '@/features/event-entries/components/entry-detail-view'

export const metadata: Metadata = { title: 'Entry details' }

export default async function EntryDetailPage({
  params,
}: {
  params: Promise<{ entryId: string }>
}) {
  const { entryId } = await params
  const id = Number(entryId)
  if (!Number.isInteger(id) || id < 1) notFound()

  return <EntryDetailView id={id} />
}
