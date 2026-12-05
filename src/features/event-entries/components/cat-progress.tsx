import { CheckCircle2, Circle } from 'lucide-react'
import Link from 'next/link'

import { Badge } from '@/shared/components/ui/badge'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/shared/components/ui/card'

import { requireEntryOwner } from '../access/require-entry-owner'
import {
  catStatusSteps,
  eventTypeLabels,
  formatTime,
  getCatStatus,
} from '../presentation/cat-status'

export async function CatProgress({ id }: { id: number }) {
  const entry = await requireEntryOwner(id)

  const { cat, event } = entry
  const judgeName = typeof event.judge === 'object' ? event.judge.name : undefined
  // An absent cat was called but did not come, so the timeline stops at "Called".
  const currentStep = catStatusSteps.indexOf(
    entry.cat_status === 'absent' ? 'called' : entry.cat_status,
  )

  return (
    <>
      <Link href="/exhibitor" className="text-sm underline-offset-4 hover:underline">
        ← My Entries
      </Link>

      <header>
        <h1 className="text-2xl font-semibold">
          #{cat.catalog_number} {cat.name}
        </h1>
        <p className="text-sm text-muted-foreground">
          {cat.breed} · {cat.color} · {cat.sex}
        </p>
      </header>

      <Card>
        <CardHeader>
          <CardTitle>
            <h2>
              {event.name} ({eventTypeLabels[event.event_type]})
            </h2>
          </CardTitle>
          {judgeName && <CardDescription>Judge: {judgeName}</CardDescription>}
        </CardHeader>
        <CardContent className="flex items-center justify-between gap-2">
          <Badge variant={entry.cat_status === 'called' ? 'default' : 'secondary'}>
            {getCatStatus(entry.cat_status).label}
          </Badge>
          <span className="text-sm text-muted-foreground">
            {entry.called_at
              ? `Called at ${formatTime(entry.called_at)}`
              : `Queue number ${entry.queue_number}`}
          </span>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>
            <h2>Rating</h2>
          </CardTitle>
        </CardHeader>
        <CardContent className="text-sm">
          {entry.cat_status === 'rated' ? (
            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
              {entry.title && (
                <>
                  <dt className="text-muted-foreground">Title</dt>
                  <dd>{entry.title}</dd>
                </>
              )}
              {entry.score != null && (
                <>
                  <dt className="text-muted-foreground">Score</dt>
                  <dd>{entry.score} / 10</dd>
                </>
              )}
              {entry.place != null && (
                <>
                  <dt className="text-muted-foreground">Place</dt>
                  <dd>{entry.place}.</dd>
                </>
              )}
            </dl>
          ) : (
            <p className="text-muted-foreground">Not rated yet.</p>
          )}
        </CardContent>
      </Card>

      <section aria-labelledby="timeline-heading">
        <h2 id="timeline-heading" className="mb-3 text-sm font-medium text-muted-foreground">
          Timeline
        </h2>
        <ol className="flex flex-col gap-4">
          {catStatusSteps.map((status, index) => {
            const step = getCatStatus(status)
            const reached = index <= currentStep
            const Icon = reached ? CheckCircle2 : Circle

            return (
              <li
                key={status}
                aria-current={index === currentStep ? 'step' : undefined}
                className={reached ? 'flex gap-3' : 'flex gap-3 text-muted-foreground'}
              >
                <Icon aria-hidden className="mt-1 size-5 shrink-0" />
                <div>
                  <p className="font-medium">{step.label}</p>
                  <p className="text-sm text-muted-foreground">{step.description}</p>
                </div>
              </li>
            )
          })}
        </ol>
      </section>
    </>
  )
}
