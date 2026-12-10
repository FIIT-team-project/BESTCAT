import type { Role } from '@/shared/data/roles'

export const roleNavigationLinks = {
  exhibitor: { href: '/exhibitor/ongoing', label: 'My Entries', sectionHref: '/exhibitor' },
  judge: { href: '/staff', label: 'My Events', sectionHref: '/staff/events' },
  steward: { href: '/staff', label: 'My Events', sectionHref: '/staff/events' },
  'chief-steward': { href: '/staff', label: 'My Events', sectionHref: '/staff/events' },
} as const satisfies Record<Role, { href: string; label: string; sectionHref: string }>
