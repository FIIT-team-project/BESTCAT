import type { Metadata } from 'next'

import { ShowScheduleView } from '@/features/show-schedule/components/show-schedule-view'

import { Navigation } from '../navigation'

export const metadata: Metadata = { title: 'Schedule' }

export default function ShowSchedulePage() {
  return (
    <div className="mx-auto flex w-full max-w-md flex-1 flex-col gap-6 p-4 sm:p-6">
      <Navigation activeView="schedule" />
      <ShowScheduleView />
    </div>
  )
}
