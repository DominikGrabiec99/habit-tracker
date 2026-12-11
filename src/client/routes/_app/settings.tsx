import { useQuery } from '@tanstack/react-query'
import { createFileRoute, useRouter } from '@tanstack/react-router'
import { ScreenHeader } from '@/client/components/ui/ScreenHeader'
import { LogoutSection } from '@/client/features/auth/LogoutSection'
import { PasskeyStep } from '@/client/features/auth/PasskeyStep'
import { meQueryOptions } from '@/client/features/auth/queries'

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
        <section aria-labelledby="passkey-heading" className="flex flex-col gap-3 rounded-card border border-line bg-surface p-4">
          <h2 id="passkey-heading" className="font-display text-lg font-semibold">
            Klucz dostępu
          </h2>
          <PasskeyStep mode="settings" hasPasskey={me.data?.hasPasskey} onDone={() => void router.invalidate()} />
        </section>
        <LogoutSection />
      </div>
    </>
  )
}
