import { useQuery, useQueryClient } from '@tanstack/react-query'
import { createFileRoute, useRouter } from '@tanstack/react-router'
import { Card, CardTitle } from '@/client/components/molecules/Card'
import { ScreenHeader } from '@/client/components/organisms/ScreenHeader'
import { LogoutSection } from '@/client/features/auth/LogoutSection'
import { PasskeyStep } from '@/client/features/auth/PasskeyStep'
import { meQueryOptions } from '@/client/features/auth/queries'
import { queryKeys } from '@/client/lib/queryKeys'
import { NotificationsSection } from '@/client/features/settings/NotificationsSection'
import { IcsSection } from '@/client/features/settings/IcsSection'
import { DevicesSection } from '@/client/features/settings/DevicesSection'
import { ExportSection } from '@/client/features/settings/ExportSection'
import { PasskeysList } from '@/client/features/settings/PasskeysList'
import { PasswordSection } from '@/client/features/settings/PasswordSection'
import { ThemeSection } from '@/client/features/settings/ThemeSection'

export const Route = createFileRoute('/_app/settings')({
  component: SettingsPage,
})

function SettingsPage() {
  const router = useRouter()
  const qc = useQueryClient()
  const me = useQuery(meQueryOptions)
  return (
    <>
      <ScreenHeader title="Ustawienia" />
      <div className="flex flex-col gap-6">
        <Card asChild>
          <section aria-labelledby="passkey-heading">
            <CardTitle id="passkey-heading">Klucz dostępu</CardTitle>
            <PasskeyStep mode="settings" hasPasskey={me.data?.hasPasskey} onDone={() => {
                void router.invalidate()
                void qc.invalidateQueries({ queryKey: queryKeys.passkeys })
              }} />
            <PasskeysList />
          </section>
        </Card>
        <DevicesSection />
        <PasswordSection />
        <ThemeSection />
        <NotificationsSection />
        <IcsSection />
        <ExportSection />
        <LogoutSection />
      </div>
    </>
  )
}
