import type { CollectionConfig } from 'payload'

import { exportShowEndpoint } from '@/features/show-export/endpoints/export-show-endpoint'
import { importShowEndpoint } from '@/features/show-import/endpoints/import-show-endpoint'

import { validateActiveShow, validateShowDates } from './shows/validation'

export const Shows: CollectionConfig = {
  slug: 'shows',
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
      relationTo: 'users',
      required: true,
      index: true,
    },
    {
      name: 'organization',
      type: 'text',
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
      admin: { date: { pickerAppearance: 'dayOnly' } },
    },
    {
      name: 'end_date',
      type: 'date',
      admin: { date: { pickerAppearance: 'dayOnly' } },
    },
    {
      name: 'city',
      type: 'text',
      required: true,
    },
    {
      name: 'country',
      type: 'text',
      required: true,
    },
    {
      name: 'license_number',
      type: 'text',
      required: true,
    },
    {
      name: 'is_active',
      type: 'checkbox',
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
