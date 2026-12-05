import { Card, CardContent, CardHeader, CardTitle } from '@/shared/components/ui/card'
import { Empty, EmptyHeader, EmptyTitle } from '@/shared/components/ui/empty'
import { findActiveShow } from '@/shared/data/find-active-show'
import { getPayloadClient } from '@/shared/data/get-payload-client'

import { findOngoingEvents } from '../data/ongoing-events'
import { findPublicTableQueues } from '../data/public-queues'

export async function CallingBoard() {
  const payload = await getPayloadClient()
  const show = await findActiveShow(payload)
  const ongoing = show ? await findOngoingEvents(payload, show.id) : []
  const queues = await findPublicTableQueues(
    payload,
    ongoing.filter((event) => event.event_type === 'table').map((event) => event.id),
  )

  return (
    <>
      {ongoing.length > 0 ? (
        <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
          {ongoing.map((event) => {
            const queue = queues.get(event.id)

            return (
              <li key={event.id} className="min-w-0">
                <Card className="h-full">
                  <CardHeader>
                    <CardTitle>
                      <h2 className="text-xl font-semibold">{event.name}</h2>
                    </CardTitle>
                  </CardHeader>
                  {queue && (
                    <CardContent className="flex flex-col gap-4">
                      <div>
                        <p className="text-sm text-muted-foreground">Now called</p>
                        {queue.current === null ? (
                          <p className="text-lg">No cat called</p>
                        ) : (
                          <p className="text-5xl font-semibold tabular-nums lg:text-6xl">
                            #{queue.current}
                          </p>
                        )}
                      </div>
                      <div>
                        <p className="text-sm text-muted-foreground">Up next</p>
                        {queue.upcoming.length > 0 ? (
                          <ol className="flex flex-wrap gap-x-4 gap-y-1 text-2xl font-semibold tabular-nums">
                            {queue.upcoming.map((number, index) => (
                              <li key={`${number}-${index}`}>#{number}</li>
                            ))}
                          </ol>
                        ) : (
                          <p className="text-lg">No cats waiting</p>
                        )}
                      </div>
                    </CardContent>
                  )}
                </Card>
              </li>
            )
          })}
        </ul>
      ) : (
        <Empty>
          <EmptyHeader>
            <EmptyTitle>
              {show ? 'No events are ongoing.' : 'No show is currently active.'}
            </EmptyTitle>
          </EmptyHeader>
        </Empty>
      )}
    </>
  )
}
