// Run against an empty database with: pnpm payload run seed-local.ts
// Accounts (password test-password):
//   owner@example.com   – exhibitor, sees My Entries
//   judge@example.com   – judge of "Table 3", rates cats
//   steward@example.com – exhibitor, steward of "Table 3", and chief steward
//   admin@example.com   – admin panel /admin
import config from '@payload-config'
import { getPayload } from 'payload'

import type { Role } from './src/shared/access/roles'

const payload = await getPayload({ config })

const createUser = (email: string, name: string, roles: Role[], phone_number?: string) =>
  payload.create({
    collection: 'users',
    data: { email, password: 'test-password', name, roles, phone_number },
  })

const owner = await createUser('owner@example.com', 'Owner', ['exhibitor'], '+421 900 123 456')
const otherOwner = await createUser(
  'other@example.com',
  'Other owner',
  ['exhibitor'],
  '+421 900 654 321',
)
const judge = await createUser('judge@example.com', 'Anna Nováková', ['judge'])
const steward = await createUser('steward@example.com', 'Peter Steward', [
  'exhibitor',
  'steward',
  'chief-steward',
])

await payload.create({
  collection: 'admins',
  data: { email: 'admin@example.com', password: 'test-password' },
})

const show = await payload.create({
  collection: 'shows',
  data: {
    chief_steward: steward.id,
    organization: 'WORLD CAT FEDERATION',
    show_name: 'Jubilee show',
    city: 'Bratislava',
    country: 'Slovakia',
    license_number: 'L#244205',
    start_date: '2026-12-28',
    end_date: '2026-12-29',
    is_active: true,
  },
})

const event = await payload.create({
  collection: 'events',
  data: {
    show: show.id,
    judge: judge.id,
    steward: steward.id,
    name: 'Table 3',
    event_type: 'table',
    event_date: '2026-12-28',
    status: 'planned',
  },
})

const cats = [
  { name: 'Luna', breed: 'Maine Coon', number: 128, owner, status: 'called' },
  { name: 'Bella', breed: 'Siberian', number: 135, owner, status: 'waiting' },
  { name: 'Mimi', breed: 'British Shorthair', number: 162, owner, status: 'waiting' },
  { name: 'Oskar', breed: 'Ragdoll', number: 101, owner: otherOwner, status: 'waiting' },
  { name: 'Felix', breed: 'Siamese', number: 167, owner: steward, status: 'absent' },
] as const

for (const [index, cat] of cats.entries()) {
  const created = await payload.create({
    collection: 'cats',
    data: {
      name: cat.name,
      breed: cat.breed,
      color: 'Black',
      sex: index % 2 ? 'male' : 'female',
      birthday: '2023-03-18',
      owner: cat.owner.id,
      wcf_id: `WCF-${cat.number}`,
      catalog_number: cat.number,
      show_class: 'CAC',
    },
  })
  await payload.create({
    collection: 'cat-event-entries',
    data: {
      cat: created.id,
      event: event.id,
      queue_number: index + 1,
      cat_status: cat.status,
      called_at: cat.status === 'called' ? new Date().toISOString() : undefined,
    },
  })
}

payload.logger.info(`Seeded. Queue: http://localhost:3000/staff/events/${event.id}/judging-queue`)
await payload.destroy()
