import type { ShowRole } from '@/shared/data/show-roles'

const myEventsLink = { href: '/staff', label: 'My Events', sectionHref: '/staff/events' }

export const showRoleLinks = {
  exhibitor: { href: '/exhibitor/ongoing', label: 'My Entries', sectionHref: '/exhibitor' },
  judge: myEventsLink,
  steward: myEventsLink,
  'chief-steward': myEventsLink,
} as const satisfies Record<ShowRole, { href: string; label: string; sectionHref: string }>
