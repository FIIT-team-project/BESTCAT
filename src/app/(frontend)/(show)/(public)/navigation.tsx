import Link from 'next/link'

import { buttonVariants } from '@/shared/components/ui/button'

export function Navigation({ activeView }: { activeView: 'calling-board' | 'schedule' }) {
  return (
    <nav aria-label="Show views" className="flex flex-wrap gap-1">
      <Link
        href="/calling-board"
        aria-current={activeView === 'calling-board' ? 'page' : undefined}
        className={buttonVariants({
          variant: activeView === 'calling-board' ? 'secondary' : 'ghost',
        })}
      >
        Calling Board
      </Link>
      <Link
        href="/schedule"
        aria-current={activeView === 'schedule' ? 'page' : undefined}
        className={buttonVariants({ variant: activeView === 'schedule' ? 'secondary' : 'ghost' })}
      >
        Schedule
      </Link>
    </nav>
  )
}
