import { createFileRoute, redirect, useNavigate } from '@tanstack/react-router'
import { useState } from 'react'
import { PasskeyStep } from '@/client/features/auth/PasskeyStep'
import { setupStatusQueryOptions } from '@/client/features/auth/queries'
import { SetupForm } from '@/client/features/auth/SetupForm'
import { SetupProgress } from '@/client/features/auth/SetupProgress'
import { AuthLayout } from '@/client/features/auth/AuthLayout'

export const Route = createFileRoute('/setup')({
  beforeLoad: async ({ context }) => {
    const status = await context.queryClient.fetchQuery(setupStatusQueryOptions)
    if (status.configured) throw redirect({ to: '/login' })
  },
  component: SetupPage,
})

function SetupPage() {
  const [step, setStep] = useState<'account' | 'passkey'>('account')
  const navigate = useNavigate()
  const goToday = () => void navigate({ to: '/today' })

  return step === 'account' ? (
    <AuthLayout
      title="Konfiguracja konta"
      subtitle="Ustaw hasło do aplikacji. Po zapisaniu ten ekran zniknie na stałe."
      top={<SetupProgress step={1} />}
    >
      <SetupForm onCreated={() => setStep('passkey')} />
    </AuthLayout>
  ) : (
    <AuthLayout
      title="Klucz dostępu"
      top={<SetupProgress step={2} />}
      subtitle="Dodaj klucz dostępu, aby logować się odciskiem palca lub twarzą. Hasło nadal będzie działać."
    >
      <PasskeyStep mode="setup" onDone={goToday} />
    </AuthLayout>
  )
}
