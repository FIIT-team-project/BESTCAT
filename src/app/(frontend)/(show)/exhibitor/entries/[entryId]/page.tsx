import type { Metadata } from 'next'
import { notFound } from 'next/navigation'

import { CatProgress } from '@/features/event-entries/components/cat-progress'

export const metadata: Metadata = { title: 'Cat progress' }

export default async function CatProgressPage({
  params,
}: {
  params: Promise<{ entryId: string }>
}) {
  const { entryId } = await params
  const id = Number(entryId)
  if (!Number.isInteger(id) || id < 1) notFound()

  return <CatProgress id={id} />
}
