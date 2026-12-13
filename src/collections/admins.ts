import type { CollectionConfig } from 'payload'

import { isAdmin } from '@/shared/access/is-admin'

export const Admins = {
  slug: 'admins' as const,
  admin: {
    useAsTitle: 'email',
  },
  auth: true,
  access: {
    admin: isAdmin,
    create: isAdmin,
    read: isAdmin,
    update: isAdmin,
    delete: isAdmin,
    unlock: isAdmin,
  },
  // Email and password are provided by Payload authentication.
  fields: [],
} satisfies CollectionConfig
