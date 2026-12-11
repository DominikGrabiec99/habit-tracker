import { useQueryClient } from '@tanstack/react-query'
import { useRouter } from '@tanstack/react-router'
import { useState } from 'react'
import { Button } from '@/client/components/ui/Button'
import { isApiError } from '@/client/lib/api'
import { useLogoutMutation } from './hooks'

export function LogoutSection() {
  const router = useRouter()
  const qc = useQueryClient()
  const logout = useLogoutMutation()
  const [confirming, setConfirming] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const confirm = () => {
    setError(null)
    logout.mutate(undefined, {
      onSuccess: () => {
        qc.clear()
        router.history.push('/login')
      },
      onError: (e) => setError(isApiError(e) ? e.message : 'Nie udało się wylogować. Spróbuj ponownie.'),
    })
  }

  return (
    <section aria-labelledby="logout-heading" className="flex flex-col gap-3 rounded-card border border-line bg-surface p-4">
      <h2 id="logout-heading" className="font-display text-lg font-semibold">
        Sesja
      </h2>
      {confirming ? (
        <div className="flex flex-col gap-3">
          <p className="text-[15px]">Na pewno chcesz się wylogować z tego urządzenia?</p>
          {error ? (
            <p role="alert" className="text-[15px] text-warning">
              {error}
            </p>
          ) : null}
          <div className="flex gap-3">
            <Button variant="danger" onClick={confirm} loading={logout.isPending} loadingText="Wylogowywanie…">
              Wyloguj
            </Button>
            <Button variant="secondary" onClick={() => setConfirming(false)} disabled={logout.isPending}>
              Anuluj
            </Button>
          </div>
        </div>
      ) : (
        <Button variant="secondary" onClick={() => setConfirming(true)}>
          Wyloguj
        </Button>
      )}
    </section>
  )
}
