import type { CollectionConfig } from 'payload'

import { isAdmin } from '@/shared/access/is-admin'

import { readPrivateUserField, readUsers } from './access/users'
import { generateResetPasswordEmail } from './users/reset-password-email'

export const Users: CollectionConfig = {
  slug: 'users',
  admin: {
    useAsTitle: 'email',
  },
  auth: {
    forgotPassword: {
      generateEmailHTML: generateResetPasswordEmail,
    },
  },
  hooks: {
    afterChange: [
      async ({ doc, operation, req }) => {
        if (operation === 'create' && req.user) {
          await req.payload.forgotPassword({
            collection: 'users',
            data: {
              email: doc.email,
            },
            req,
          })
        }

        return doc
      },
    ],
  },
  access: {
    admin: () => false,
    create: isAdmin,
    read: readUsers,
    update: isAdmin,
    delete: isAdmin,
    unlock: isAdmin,
  },
  fields: [
    { name: 'email', type: 'email', required: true, access: { read: readPrivateUserField } },
    {
      name: 'name',
      type: 'text',
      required: true,
    },
    {
      name: 'roles',
      type: 'select',
      hasMany: true,
      defaultValue: [],
      options: [
        { label: 'Exhibitor', value: 'exhibitor' },
        { label: 'Judge', value: 'judge' },
        { label: 'Steward', value: 'steward' },
        { label: 'Chief steward', value: 'chief-steward' },
      ],
      access: { read: readPrivateUserField, create: isAdmin, update: isAdmin },
    },
    {
      name: 'phone_number',
      type: 'text',
      access: { read: readPrivateUserField },
    },
  ],
}
