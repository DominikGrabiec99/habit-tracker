import { createFileRoute, redirect, useNavigate } from '@tanstack/react-router'
import { useState } from 'react'
import { PasskeyStep } from '@/client/features/auth/PasskeyStep'
import { setupStatusQueryOptions } from '@/client/features/auth/queries'
import { SetupForm } from '@/client/features/auth/SetupForm'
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
    <AuthLayout title="Konfiguracja" subtitle="Załóż konto właściciela. Ten ekran działa tylko raz.">
      <SetupForm onCreated={() => setStep('passkey')} />
    </AuthLayout>
  ) : (
    <AuthLayout
      title="Klucz dostępu"
      subtitle="Dodaj klucz dostępu, aby logować się odciskiem palca lub twarzą. Hasło nadal będzie działać."
    >
      <PasskeyStep mode="setup" onDone={goToday} />
    </AuthLayout>
  )
}
