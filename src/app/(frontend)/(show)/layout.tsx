import { LogoutDialog } from '@/features/auth/components/logout-dialog'
import { TopBar } from '@/features/ui-top-bar/components/top-bar'

export default function ShowLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <TopBar logoutDialog={LogoutDialog} />
      <main className="flex flex-1 flex-col">{children}</main>
    </>
  )
}
