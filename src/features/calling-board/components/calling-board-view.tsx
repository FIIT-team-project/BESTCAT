import { Card, CardContent, CardHeader, CardTitle } from '@/shared/components/ui/card'
import { Empty, EmptyHeader, EmptyTitle } from '@/shared/components/ui/empty'

import { getCallingBoard } from '../data/ongoing-events'

export async function CallingBoardView() {
  const { hasActiveShow, events } = await getCallingBoard()

  return (
    <>
      {events.length > 0 ? (
        <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
          {events.map((event) => {
            const { queue } = event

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
              {hasActiveShow ? 'No events are ongoing.' : 'No show is currently active.'}
            </EmptyTitle>
          </EmptyHeader>
        </Empty>
      )}
    </>
  )
}
