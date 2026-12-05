import type { Metadata } from 'next'

import { CallingBoard } from '@/features/live-calling/components/calling-board'

import { PublicShowNavigation } from '../public-show-navigation'

export const metadata: Metadata = { title: 'Live Calling' }

export default function CallingBoardPage() {
  return (
    <div className="mx-auto flex w-full max-w-[100rem] flex-1 flex-col gap-4 p-4 sm:p-6">
      <PublicShowNavigation activeView="live-calling" />
      <CallingBoard />
    </div>
  )
}
