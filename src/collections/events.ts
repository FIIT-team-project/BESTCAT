import type { CollectionConfig } from 'payload'

import { isAdmin } from '@/shared/access/is-admin'

import { readEvent } from './access/events'

export const Events: CollectionConfig = {
  slug: 'events',
  access: {
    create: isAdmin,
    read: readEvent,
    update: isAdmin,
    delete: isAdmin,
  },
  admin: {
    useAsTitle: 'name',
    defaultColumns: ['name', 'show', 'event_type', 'event_date', 'judge', 'steward'],
  },
  fields: [
    {
      name: 'show',
      type: 'relationship',
      relationTo: 'shows',
      required: true,
      index: true,
    },
    {
      name: 'judge',
      type: 'relationship',
      relationTo: 'users',
      required: true,
      index: true,
    },
    {
      name: 'steward',
      type: 'relationship',
      relationTo: 'users',
      // Optional until stewards are assigned; the show import does not know them yet.
      required: false,
      index: true,
    },
    {
      name: 'name',
      type: 'text',
      required: true,
    },
    {
      name: 'event_type',
      type: 'select',
      required: true,
      options: [
        { label: 'Table judging', value: 'table' },
        { label: 'Ring', value: 'ring' },
        { label: 'Best in Show', value: 'bis' },
      ],
    },
    {
      name: 'event_date',
      type: 'date',
      required: true,
      admin: {
        date: { pickerAppearance: 'dayOnly' },
      },
    },
    {
      name: 'event_time',
      type: 'text',
      admin: { description: 'Start time at the venue in 24-hour format (HH:MM).' },
      validate: (value: string | null | undefined) =>
        value == null ||
        value === '' ||
        (typeof value === 'string' &&
          value.length === 5 &&
          /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value)) ||
        'Enter a time in HH:MM format.',
    },
    {
      name: 'status',
      type: 'select',
      required: true,
      defaultValue: 'planned',
      options: [
        { label: 'Planned', value: 'planned' },
        { label: 'Ongoing', value: 'ongoing' },
        { label: 'Finished', value: 'finished' },
      ],
    },
  ],
}
