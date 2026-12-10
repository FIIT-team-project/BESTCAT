import type { Metadata } from 'next'

import { CallingBoardView } from '@/features/calling-board/components/calling-board-view'

import { Navigation } from '../navigation'

export const metadata: Metadata = { title: 'Calling Board' }

export default function CallingBoardPage() {
  return (
    <div className="mx-auto flex w-full max-w-[100rem] flex-1 flex-col gap-4 p-4 sm:p-6">
      <Navigation activeView="calling-board" />
      <CallingBoardView />
    </div>
  )
}
