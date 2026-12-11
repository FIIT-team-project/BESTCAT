import type { PayloadRequest } from 'payload'

import { isAdmin } from '@/shared/access/is-admin'
import { hasRole } from '@/shared/access/roles'

export async function isAdminOrChiefSteward(req: PayloadRequest) {
  if (isAdmin({ req })) return true
  if (req.user?.collection !== 'users' || !hasRole(req.user, 'chief-steward')) return false

  const { totalDocs } = await req.payload.count({
    collection: 'shows',
    where: { chief_steward: { equals: req.user.id } },
    overrideAccess: true,
    req,
  })
  return totalDocs > 0
}
