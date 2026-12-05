import type { CollectionConfig } from 'payload'

export const showClasses = [
  'CACP',
  'CACJ',
  'CAC',
  'CACIB',
  'CAGCIB',
  'CACE',
  'GCACE',
  'CACM',
  'CAGPIB',
  'CAPE',
  'CAPIB',
  'GCAPE',
  'P.H. - WC',
  'P.H. - WP',
  'Veteran',
  'PH_ADULT',
  'PH_NEUTER',
] as const

export type ShowClass = (typeof showClasses)[number]

const showClassLabels: Partial<Record<ShowClass, string>> = {
  PH_ADULT: 'PH Adult',
  PH_NEUTER: 'PH Neuter',
}

export const Cats: CollectionConfig = {
  slug: 'cats',
  admin: {
    useAsTitle: 'name',
    defaultColumns: ['catalog_number', 'name', 'breed', 'owner', 'wcf_id'],
  },
  fields: [
    // name, birthday, owner and wcf_id are temporarily optional because the show import
    // spreadsheet does not contain them yet. See docs/show-import.md.
    {
      name: 'name',
      type: 'text',
      required: false,
    },
    {
      name: 'breed',
      type: 'text',
      required: true,
    },
    {
      name: 'color',
      type: 'text',
      required: true,
    },
    {
      name: 'sex',
      type: 'text',
      required: true,
    },
    {
      name: 'birthday',
      type: 'date',
      required: false,
      admin: {
        date: { pickerAppearance: 'dayOnly' },
      },
    },
    {
      name: 'owner',
      type: 'relationship',
      relationTo: 'users',
      required: false,
      index: true,
    },
    {
      name: 'wcf_id',
      label: 'WCF ID',
      type: 'text',
      required: false,
    },
    {
      name: 'catalog_number',
      label: 'Catalog number',
      type: 'number',
      required: true,
      min: 1,
      admin: {
        description: 'Number of the cat in the catalog of the current show.',
      },
    },
    {
      name: 'show_class',
      type: 'select',
      options: showClasses.map((value) => ({ value, label: showClassLabels[value] ?? value })),
    },
    {
      name: 'wcf_group',
      type: 'text',
    },
    {
      name: 'category',
      type: 'number',
      min: 1,
    },
  ],
}
