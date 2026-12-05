import type { Metadata } from 'next'

import { ShowSchedule } from '@/features/show-schedule/components/show-schedule'

import { PublicShowNavigation } from '../public-show-navigation'

export const metadata: Metadata = { title: 'Schedule' }

export default function ShowSchedulePage() {
  return (
    <div className="mx-auto flex w-full max-w-md flex-1 flex-col gap-6 p-4 sm:p-6">
      <PublicShowNavigation activeView="schedule" />
      <ShowSchedule />
    </div>
  )
}
