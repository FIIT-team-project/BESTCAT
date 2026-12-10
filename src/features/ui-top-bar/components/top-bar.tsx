import { getTopBar } from '../data/get-show-navigation'
import { TopBarClient, type LogoutDialogComponent } from './top-bar-client'

export async function TopBar({ logoutDialog }: { logoutDialog: LogoutDialogComponent }) {
  const { links, name, activeShowName } = await getTopBar()

  return (
    <TopBarClient
      links={links}
      name={name}
      activeShowName={activeShowName}
      logoutDialog={logoutDialog}
    />
  )
}
