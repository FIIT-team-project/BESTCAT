import Link from 'next/link'

import { buttonVariants } from '@/shared/components/ui/button'

const tabs = [
  { id: 'ongoing', label: 'Ongoing' },
  { id: 'upcoming', label: 'Upcoming' },
  { id: 'results', label: 'Results' },
] as const

export function EntriesNavigation({ activeTab }: { activeTab: (typeof tabs)[number]['id'] }) {
  return (
    <nav aria-label="My Entries views" className="flex flex-wrap gap-1">
      {tabs.map(({ id, label }) => {
        const isActive = id === activeTab
        return (
          <Link
            key={id}
            href={`/exhibitor/${id}`}
            aria-current={isActive ? 'page' : undefined}
            className={buttonVariants({ variant: isActive ? 'secondary' : 'ghost' })}
          >
            {label}
          </Link>
        )
      })}
    </nav>
  )
}
