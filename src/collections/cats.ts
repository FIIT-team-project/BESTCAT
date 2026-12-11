import type { CollectionConfig } from 'payload'

import { manageCats, readCats, readJudgingCatField, readOwnedCatField } from './access/cats'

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
  access: { create: manageCats, read: readCats, update: manageCats, delete: manageCats },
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
      access: { read: readOwnedCatField },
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
      access: { read: readOwnedCatField },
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
      access: { read: readJudgingCatField },
      required: false,
      admin: {
        date: { pickerAppearance: 'dayOnly' },
      },
    },
    {
      name: 'owner',
      type: 'relationship',
      access: { read: readOwnedCatField },
      relationTo: 'users',
      required: false,
      index: true,
    },
    {
      name: 'wcf_id',
      access: { read: readOwnedCatField },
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
      access: { read: readJudgingCatField },
      options: showClasses.map((value) => ({ value, label: showClassLabels[value] ?? value })),
    },
    {
      name: 'wcf_group',
      type: 'text',
      access: { read: readOwnedCatField },
    },
    {
      name: 'category',
      type: 'number',
      access: { read: readOwnedCatField },
      min: 1,
    },
  ],
}
