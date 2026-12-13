import { randomBytes } from 'node:crypto'

import type { Payload, PayloadRequest } from 'payload'

import type { User } from '@/payload-types'

import type { ShowImportContact, ShowImportData } from '../types'

/** Judges and stewards from the judges sheet and cat owners, one per email. */
export function importContacts(data: ShowImportData, judgeCodes: string[], stewardCodes: string[]) {
  const contacts = new Map<string, ShowImportContact>()
  const add = (contact: ShowImportContact | undefined) => {
    if (contact && !contacts.has(contact.email)) contacts.set(contact.email, contact)
  }
  for (const code of judgeCodes) add(data.judgeContacts[code])
  for (const code of stewardCodes) add(data.judgeContacts[code]?.steward)
  for (const cat of data.cats) add(cat.owner)
  return contacts
}

/** Existing users by (lowercase) email. */
export async function findUsersByEmail(
  payload: Payload,
  emails: string[],
  req?: Partial<PayloadRequest>,
) {
  if (emails.length === 0) return new Map<string, User>()
  const { docs } = await payload.find({
    collection: 'users',
    where: { email: { in: emails } },
    depth: 0,
    limit: 0,
    pagination: false,
    req,
  })
  return new Map(docs.map((user) => [user.email.toLowerCase(), user]))
}

/**
 * Finds a user for every contact by email and creates the missing ones.
 *
 * New users get a random password; once the import succeeds, `importShow` emails them a link to
 * set their own password. Existing users keep their data; only a missing
 * phone number is filled in, because calling a cat sends an SMS to its owner.
 */
export async function resolveContacts(
  payload: Payload,
  contacts: Map<string, ShowImportContact>,
  createdUserIds: number[],
  req?: Partial<PayloadRequest>,
) {
  const users = await findUsersByEmail(payload, [...contacts.keys()], req)
  const userIds = new Map<string, number>()

  for (const contact of contacts.values()) {
    const existing = users.get(contact.email)
    if (existing) {
      if (contact.phone && !existing.phone_number) {
        await payload.update({
          collection: 'users',
          id: existing.id,
          data: { phone_number: contact.phone },
          depth: 0,
          req,
        })
      }
      userIds.set(contact.email, existing.id)
      continue
    }

    // Created without the admin's request, so the Users hook does not email them yet: if the
    // import fails, these users are deleted again and must not have been invited.
    const user = await payload.create({
      collection: 'users',
      data: {
        email: contact.email,
        name: contact.name || contact.email.split('@')[0],
        phone_number: contact.phone,
        password: randomBytes(24).toString('base64url'),
      },
      depth: 0,
    })
    createdUserIds.push(user.id)
    userIds.set(contact.email, user.id)
  }

  return userIds
}
