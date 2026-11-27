import { getFrontendSession } from '@/lib/frontend-session'
import { findActiveShow, getShowNavigation } from '@/lib/shows'

import { TopBar } from './top-bar'

export default async function ShowLayout({ children }: { children: React.ReactNode }) {
  const { payload, user } = await getFrontendSession()
  const show = await findActiveShow(payload)
  const navigation = await getShowNavigation(payload, user, show?.id)

  return (
    <>
      <TopBar {...navigation} activeShowName={show?.show_name} />
      <main className="flex flex-1 flex-col">{children}</main>
    </>
  )
}
