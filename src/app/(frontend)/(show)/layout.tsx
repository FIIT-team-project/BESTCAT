import { getSession } from '@/shared/auth/get-session'
import { getShowNavigation } from '@/shared/navigation/get-show-navigation'
import { findActiveShow } from '@/shared/data/find-active-show'

import { TopBar } from './top-bar'

export default async function ShowLayout({ children }: { children: React.ReactNode }) {
  const { payload, user } = await getSession()
  const show = await findActiveShow(payload)
  const navigation = await getShowNavigation(payload, user, show?.id)

  return (
    <>
      <TopBar {...navigation} activeShowName={show?.show_name} />
      <main className="flex flex-1 flex-col">{children}</main>
    </>
  )
}
