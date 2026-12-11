import type { CollectionConfig } from 'payload'

import { isAdmin } from '@/shared/access/is-admin'

import { exportShowEndpoint } from '@/features/show-export/endpoints/export-show-endpoint'
import { importShowEndpoint } from '@/features/show-import/endpoints/import-show-endpoint'

import { validateActiveShow, validateShowDates } from './shows/validation'
import { readShow, readShowManagementField, updateShow } from './access/shows'

export const Shows: CollectionConfig = {
  slug: 'shows',
  access: { create: isAdmin, read: readShow, update: updateShow, delete: isAdmin },
  admin: {
    useAsTitle: 'show_name',
    defaultColumns: ['show_name', 'city', 'country', 'is_active'],
  },
  hooks: {
    beforeValidate: [validateShowDates],
  },
  endpoints: [importShowEndpoint, exportShowEndpoint],
  fields: [
    {
      name: 'chief_steward',
      type: 'relationship',
      access: { read: readShowManagementField },
      relationTo: 'users',
      required: true,
      index: true,
    },
    {
      name: 'organization',
      type: 'text',
      access: { read: readShowManagementField },
      required: true,
    },
    {
      name: 'show_name',
      type: 'text',
      required: true,
    },
    {
      name: 'start_date',
      type: 'date',
      access: { read: readShowManagementField },
      admin: { date: { pickerAppearance: 'dayOnly' } },
    },
    {
      name: 'end_date',
      type: 'date',
      access: { read: readShowManagementField },
      admin: { date: { pickerAppearance: 'dayOnly' } },
    },
    {
      name: 'city',
      type: 'text',
      access: { read: readShowManagementField },
      required: true,
    },
    {
      name: 'country',
      type: 'text',
      access: { read: readShowManagementField },
      required: true,
    },
    {
      name: 'license_number',
      type: 'text',
      access: { read: readShowManagementField },
      required: true,
    },
    {
      name: 'is_active',
      type: 'checkbox',
      access: { read: readShowManagementField },
      defaultValue: false,
      required: true,
      admin: {
        description:
          'Only one show can be active. Deactivate the current show before activating another.',
      },
      validate: validateActiveShow,
    },
    {
      name: 'import',
      type: 'ui',
      admin: {
        components: {
          Field: '/features/show-import/components/show-import#ShowImport',
        },
      },
    },
    {
      name: 'export',
      type: 'ui',
      admin: {
        components: {
          Field: '/features/show-export/components/show-export#ShowExport',
        },
      },
    },
  ],
}
