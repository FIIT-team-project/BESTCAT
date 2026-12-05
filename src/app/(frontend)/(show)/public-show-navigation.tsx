import Link from 'next/link'

import { buttonVariants } from '@/shared/components/ui/button'

const views = [
  { id: 'live-calling', href: '/live-calling', label: 'Live Calling' },
  { id: 'schedule', href: '/schedule', label: 'Schedule' },
] as const

export function PublicShowNavigation({ activeView }: { activeView: (typeof views)[number]['id'] }) {
  return (
    <nav aria-label="Show views" className="flex flex-wrap gap-1">
      {views.map(({ id, href, label }) => (
        <Link
          key={id}
          href={href}
          aria-current={id === activeView ? 'page' : undefined}
          className={buttonVariants({ variant: id === activeView ? 'secondary' : 'ghost' })}
        >
          {label}
        </Link>
      ))}
    </nav>
  )
}
