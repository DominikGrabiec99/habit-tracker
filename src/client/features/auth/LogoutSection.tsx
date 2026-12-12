import { useQueryClient } from '@tanstack/react-query'
import { useRouter } from '@tanstack/react-router'
import { useState } from 'react'
import { Button } from '@/client/components/atoms/Button'
import { Card, CardTitle } from '@/client/components/molecules/Card'
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/client/components/organisms/AlertDialog'
import { isApiError } from '@/client/lib/api'
import { clearPersistedCache } from '@/client/lib/persistence'
import { useLogoutMutation } from './hooks'

export function LogoutSection() {
  const router = useRouter()
  const qc = useQueryClient()
  const logout = useLogoutMutation()
  const [open, setOpen] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const confirm = () => {
    setError(null)
    logout.mutate(undefined, {
      onSuccess: () => {
        qc.clear()
        void clearPersistedCache()
        router.history.push('/login')
      },
      onError: (e) => setError(isApiError(e) ? e.message : 'Nie udało się wylogować. Spróbuj ponownie.'),
    })
  }

  return (
    <Card asChild>
      <section aria-labelledby="logout-heading">
        <CardTitle id="logout-heading">Sesja</CardTitle>
        <AlertDialog
          open={open}
          onOpenChange={(next) => {
            // Nie zamykamy okna w trakcie wylogowywania.
            if (logout.isPending) return
            setOpen(next)
            if (next) setError(null)
          }}
        >
          <AlertDialogTrigger asChild>
            <Button variant="outline">Wyloguj</Button>
          </AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Wylogować się?</AlertDialogTitle>
              <AlertDialogDescription>Na pewno chcesz się wylogować z tego urządzenia?</AlertDialogDescription>
            </AlertDialogHeader>
            {error ? (
              <p role="alert" className="text-[15px] text-destructive">
                {error}
              </p>
            ) : null}
            <AlertDialogFooter>
              {/* aria-disabled zamiast disabled: przycisk zostaje fokusowalny (fokus nie ginie w trakcie wylogowania). */}
              <AlertDialogCancel
                aria-disabled={logout.isPending || undefined}
                className="aria-disabled:cursor-not-allowed aria-disabled:opacity-60"
                onClick={(e) => {
                  if (logout.isPending) e.preventDefault()
                }}
              >
                Anuluj
              </AlertDialogCancel>
              <Button
                variant="destructive"
                loading={logout.isPending}
                loadingText="Wylogowywanie…"
                onClick={(e) => {
                  // Okno zostaje otwarte na czas żądania i ewentualny błąd.
                  e.preventDefault()
                  confirm()
                }}
              >
                Wyloguj
              </Button>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </section>
    </Card>
  )
}
