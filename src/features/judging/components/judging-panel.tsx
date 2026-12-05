import Link from 'next/link'
import { notFound } from 'next/navigation'

import { Badge } from '@/shared/components/ui/badge'
import { Card, CardContent, CardHeader, CardTitle } from '@/shared/components/ui/card'
import { getCatStatus } from '@/features/event-entries/presentation/cat-status'

import { requireJudge } from '../access/require-judge'
import { findEntryForJudge } from '../data/rating'
import { RatingForm } from './rating-form'

const ageInYears = (birthday: string) => {
  const born = new Date(birthday)
  const now = new Date()
  const age = now.getFullYear() - born.getFullYear()
  const hadBirthday =
    now.getMonth() > born.getMonth() ||
    (now.getMonth() === born.getMonth() && now.getDate() >= born.getDate())
  return hadBirthday ? age : age - 1
}

export async function JudgingPanel({ eventId, entryId }: { eventId: number; entryId: number }) {
  const { payload, user } = await requireJudge(eventId)
  const entry = await findEntryForJudge(payload, user, eventId, entryId)
  if (!entry) notFound()

  const { cat } = entry

  return (
    <>
      <Link
        href={`/staff/events/${eventId}/steward`}
        className="text-sm underline-offset-4 hover:underline"
      >
        ← {entry.event.name}
      </Link>

      <Card>
        <CardHeader>
          <CardTitle>
            <h1 className="text-2xl font-semibold">Judge cat #{cat.catalog_number}</h1>
          </CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-1 text-sm">
          <p>Breed: {cat.breed}</p>
          {cat.birthday && <p>Age: {ageInYears(cat.birthday)}</p>}
          <p>Sex: {cat.sex}</p>
          {cat.show_class && <p>Class: {cat.show_class}</p>}
          {entry.cat_status !== 'called' && (
            <Badge variant="secondary" className="mt-2">
              {getCatStatus(entry.cat_status).label}
            </Badge>
          )}
        </CardContent>
      </Card>

      {/* Pass only the rating fields: the entry also holds the owner's contact details. */}
      <RatingForm
        entry={{
          id: entry.id,
          title: entry.title,
          score: entry.score,
          place: entry.place,
        }}
        eventId={eventId}
      />
    </>
  )
}
