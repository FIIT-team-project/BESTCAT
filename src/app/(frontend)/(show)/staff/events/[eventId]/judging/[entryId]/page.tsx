import type { Metadata } from 'next'
import { notFound } from 'next/navigation'

import { JudgingView } from '@/features/judging/components/judging-view'

export const metadata: Metadata = { title: 'Judge cat' }

export default async function RateEntryPage({
  params,
}: {
  params: Promise<{ eventId: string; entryId: string }>
}) {
  const { eventId: rawEventId, entryId: rawEntryId } = await params
  const eventId = Number(rawEventId)
  const entryId = Number(rawEntryId)
  if (![eventId, entryId].every((id) => Number.isInteger(id) && id > 0)) notFound()

  return <JudgingView eventId={eventId} entryId={entryId} />
}
