import type { CollectionConfig } from 'payload'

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
  },
  fields: [
    {
      name: 'name',
      type: 'text',
      required: true,
    },
    {
      name: 'phone_number',
      type: 'text',
    },
  ],
}
