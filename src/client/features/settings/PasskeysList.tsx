import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/client/components/atoms/Button'
import { Skeleton } from '@/client/components/atoms/Skeleton'
import { CardDescription } from '@/client/components/molecules/Card'
import { ErrorState } from '@/client/components/organisms/ErrorState'
import { isApiError } from '@/client/lib/api'
import { saveErrorMessage } from '@/client/lib/messages'
import type { PasskeyDto } from '@/shared/schemas/auth'
import { ConfirmDialog } from './ConfirmDialog'
import { formatAddedDate, formatLastActivity } from './format'
import { passkeysQueryOptions, useRemovePasskey } from './hooks'

/** Lista zapisanych kluczy dostępu z usuwaniem (hasło zawsze istnieje, więc usunięcie nie blokuje logowania). */
export function PasskeysList() {
  const query = useQuery(passkeysQueryOptions)
  const remove = useRemovePasskey()
  const [target, setTarget] = useState<PasskeyDto | null>(null)
  const items = query.data?.items ?? []

  let body
  if (query.isPending) {
    body = (
      <div role="status" aria-label="Wczytywanie kluczy dostępu" className="flex flex-col gap-3">
        <Skeleton className="h-14 w-full" />
      </div>
    )
  } else if (query.isError) {
    body = (
      <ErrorState
        message={isApiError(query.error) && query.error.isNetwork ? 'Brak połączenia z internetem.' : 'Nie udało się wczytać kluczy dostępu.'}
        onRetry={() => void query.refetch()}
        retrying={query.isFetching}
      />
    )
  } else if (items.length === 0) {
    body = <CardDescription>Nie masz zapisanych kluczy dostępu. Logujesz się hasłem.</CardDescription>
  } else {
    body = (
      <ul aria-label="Klucze dostępu" className="flex flex-col">
        {items.map((key) => (
          <li key={key.credentialId} className="flex min-h-14 items-center gap-3 border-b border-line py-2 last:border-b-0">
            <div className="min-w-0 flex-1">
              <p className="text-[15px] font-semibold break-words">{key.deviceName ?? 'Klucz dostępu'}</p>
              <p className="text-sm text-muted-foreground">
                Dodany {formatAddedDate(key.createdAt)}
                {key.lastUsedAt ? `, ostatnio użyty: ${formatLastActivity(key.lastUsedAt)}` : ', jeszcze nie użyty'}
              </p>
            </div>
            <Button
              variant="outline"
              aria-label={`Usuń klucz dostępu: ${key.deviceName ?? 'Klucz dostępu'}`}
              onClick={() => {
                remove.reset()
                setTarget(key)
              }}
            >
              Usuń
            </Button>
          </li>
        ))}
      </ul>
    )
  }

  return (
    <div className="flex flex-col gap-2">
      <h3 className="text-sm font-semibold">Zapisane klucze</h3>
      {body}
      <ConfirmDialog
        open={target !== null}
        onOpenChange={(open) => !open && setTarget(null)}
        title="Usunąć klucz dostępu?"
        description="Nie zalogujesz się już tym kluczem (Face ID / odciskiem palca). Logowanie hasłem nadal działa, a nowy klucz możesz dodać w każdej chwili."
        confirmLabel="Usuń"
        pendingLabel="Usuwanie…"
        pending={remove.isPending}
        error={remove.isError ? saveErrorMessage(remove.error) : null}
        onConfirm={() => {
          if (!target) return
          remove.mutate(target.credentialId, {
            onSuccess: () => {
              setTarget(null)
              toast.success('Usunięto klucz dostępu')
            },
          })
        }}
      />
    </div>
  )
}
