import { useQuery } from '@tanstack/react-query'
import { createFileRoute, useRouter } from '@tanstack/react-router'
import { Card, CardTitle } from '@/client/components/molecules/Card'
import { ScreenHeader } from '@/client/components/organisms/ScreenHeader'
import { LogoutSection } from '@/client/features/auth/LogoutSection'
import { PasskeyStep } from '@/client/features/auth/PasskeyStep'
import { meQueryOptions } from '@/client/features/auth/queries'
import { NotificationsSection } from '@/client/features/settings/NotificationsSection'
import { IcsSection } from '@/client/features/settings/IcsSection'

export const Route = createFileRoute('/_app/settings')({
  component: SettingsPage,
})

function SettingsPage() {
  const router = useRouter()
  const me = useQuery(meQueryOptions)
  return (
    <>
      <ScreenHeader title="Ustawienia" />
      <div className="flex flex-col gap-6">
        <Card asChild>
          <section aria-labelledby="passkey-heading">
            <CardTitle id="passkey-heading">Klucz dostępu</CardTitle>
            <PasskeyStep mode="settings" hasPasskey={me.data?.hasPasskey} onDone={() => void router.invalidate()} />
          </section>
        </Card>
        <NotificationsSection />
        <IcsSection />
        <LogoutSection />
      </div>
    </>
  )
}
