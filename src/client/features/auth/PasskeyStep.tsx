import { useState } from 'react'
import { Button } from '@/client/components/ui/Button'
import { toast } from '@/client/components/ui/toastStore'
import { isApiError } from '@/client/lib/api'
import { isPasskeySupported } from './passkey'
import { usePasskeyRegistrationMutation } from './hooks'

interface PasskeyStepProps {
  mode: 'setup' | 'settings'
  /** Wywoływane po dodaniu klucza lub „Pomiń na razie” / „Przejdź dalej”. */
  onDone: () => void
  hasPasskey?: boolean
}

export function PasskeyStep({ mode, onDone, hasPasskey = false }: PasskeyStepProps) {
  const mutation = usePasskeyRegistrationMutation()
  const [cancelled, setCancelled] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const supported = isPasskeySupported()

  const add = () => {
    setCancelled(false)
    setError(null)
    mutation.mutate(undefined, {
      onSuccess: (r) => {
        if (r.cancelled) return setCancelled(true)
        toast.success('Klucz dostępu dodany.')
        if (mode === 'setup') onDone()
      },
      onError: (e) => setError(isApiError(e) ? e.message : 'Nie udało się dodać klucza dostępu. Spróbuj ponownie.'),
    })
  }

  if (!supported) {
    return (
      <div className="flex flex-col gap-4">
        <p className="rounded-ctl bg-accent-light px-3.5 py-3 text-[15px] text-accent-dark">
          Ta przeglądarka nie obsługuje kluczy dostępu. Możesz logować się hasłem.
        </p>
        {mode === 'setup' ? (
          <Button size="lg" fullWidth onClick={onDone}>
            Przejdź dalej
          </Button>
        ) : null}
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-4">
      {mode === 'settings' && hasPasskey ? (
        <p className="text-[15px] text-text-muted">Masz już dodany klucz dostępu. Możesz dodać kolejny na tym urządzeniu.</p>
      ) : null}
      {cancelled ? (
        <p role="status" className="rounded-ctl bg-warning-bg px-3.5 py-3 text-[15px] text-warning">
          Anulowano dodawanie klucza.
        </p>
      ) : null}
      {error ? (
        <p role="alert" className="rounded-ctl bg-warning-bg px-3.5 py-3 text-[15px] text-warning">
          {error}
        </p>
      ) : null}
      <Button size="lg" fullWidth onClick={add} loading={mutation.isPending} loadingText="Dodawanie klucza…">
        {cancelled || error ? 'Spróbuj ponownie' : 'Dodaj klucz dostępu'}
      </Button>
      {mode === 'setup' ? (
        <Button variant="ghost" size="lg" fullWidth onClick={onDone} disabled={mutation.isPending}>
          Pomiń na razie
        </Button>
      ) : null}
    </div>
  )
}
