import type { Metadata } from 'next'
import { notFound } from 'next/navigation'

import { JudgingQueueView } from '@/features/judging-queue/components/judging-queue-view'

export const metadata: Metadata = { title: 'Cat queue' }

export default async function JudgingQueuePage({
  params,
  searchParams,
}: {
  params: Promise<{ eventId: string }>
  searchParams: Promise<{ catalogNumber?: string | string[] }>
}) {
  const { eventId: rawEventId } = await params
  const eventId = Number(rawEventId)
  if (!Number.isInteger(eventId) || eventId < 1) notFound()

  const { catalogNumber } = await searchParams
  return (
    <JudgingQueueView
      eventId={eventId}
      catalogNumber={typeof catalogNumber === 'string' ? catalogNumber : undefined}
    />
  )
}
