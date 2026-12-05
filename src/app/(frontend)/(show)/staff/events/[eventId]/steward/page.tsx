import type { Metadata } from 'next'
import { notFound } from 'next/navigation'

import { EventQueue } from '@/features/event-queue/components/event-queue'

export const metadata: Metadata = { title: 'Cat queue' }

export default async function EventQueuePage({
  params,
  searchParams,
}: {
  params: Promise<{ eventId: string }>
  searchParams: Promise<{ q?: string | string[] }>
}) {
  const { eventId: rawEventId } = await params
  const eventId = Number(rawEventId)
  if (!Number.isInteger(eventId) || eventId < 1) notFound()

  const { q } = await searchParams
  return <EventQueue eventId={eventId} q={typeof q === 'string' ? q : undefined} />
}
