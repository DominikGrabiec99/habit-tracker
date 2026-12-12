import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { toast } from 'sonner'
import { Badge } from '@/client/components/atoms/Badge'
import { Button } from '@/client/components/atoms/Button'
import { Skeleton } from '@/client/components/atoms/Skeleton'
import { Card, CardDescription, CardTitle } from '@/client/components/molecules/Card'
import { ErrorState } from '@/client/components/organisms/ErrorState'
import { isApiError } from '@/client/lib/api'
import { saveErrorMessage } from '@/client/lib/messages'
import type { SessionDto } from '@/shared/schemas/auth'
import { ConfirmDialog } from './ConfirmDialog'
import { formatLastActivity } from './format'
import { sessionsQueryOptions, useRevokeOtherSessions, useRevokeSession } from './hooks'

/** Ustawienia → „Urządzenia”: aktywne sesje, wylogowanie jednej albo wszystkich innych. */
export function DevicesSection() {
  const query = useQuery(sessionsQueryOptions)
  const revoke = useRevokeSession()
  const revokeOthers = useRevokeOtherSessions()
  const [target, setTarget] = useState<SessionDto | null>(null)
  const [confirmAll, setConfirmAll] = useState(false)
  const sessions = query.data?.items ?? []
  const others = sessions.filter((s) => !s.current)

  let body
  if (query.isPending) {
    body = (
      <div role="status" aria-label="Wczytywanie urządzeń" className="flex flex-col gap-3">
        <Skeleton className="h-14 w-full" />
        <Skeleton className="h-14 w-full" />
      </div>
    )
  } else if (query.isError) {
    body = (
      <ErrorState
        message={isApiError(query.error) && query.error.isNetwork ? 'Brak połączenia z internetem.' : 'Nie udało się wczytać urządzeń.'}
        onRetry={() => void query.refetch()}
        retrying={query.isFetching}
      />
    )
  } else if (sessions.length === 0) {
    body = <CardDescription>Brak aktywnych sesji.</CardDescription>
  } else {
    body = (
      <>
        <ul aria-label="Urządzenia" className="flex flex-col">
          {sessions.map((session) => (
            <li key={session.id} className="flex min-h-14 items-center gap-3 border-b border-line py-2 last:border-b-0">
              <div className="min-w-0 flex-1">
                <p className="flex flex-wrap items-center gap-2 text-[15px] font-semibold">
                  <span className="break-words">{session.deviceName ?? 'Nieznane urządzenie'}</span>
                  {session.current ? <Badge variant="secondary">To urządzenie</Badge> : null}
                </p>
                <p className="text-sm text-muted-foreground">Ostatnia aktywność: {formatLastActivity(session.lastSeenAt)}</p>
              </div>
              {session.current ? null : (
                <Button
                  variant="outline"
                  aria-label={`Wyloguj urządzenie: ${session.deviceName ?? 'Nieznane urządzenie'}`}
                  onClick={() => {
                    revoke.reset()
                    setTarget(session)
                  }}
                >
                  Wyloguj
                </Button>
              )}
            </li>
          ))}
        </ul>
        {others.length > 0 ? (
          <Button
            variant="outline"
            onClick={() => {
              revokeOthers.reset()
              setConfirmAll(true)
            }}
          >
            Wyloguj wszystkie inne
          </Button>
        ) : (
          <CardDescription>Nie ma innych zalogowanych urządzeń.</CardDescription>
        )}
      </>
    )
  }

  return (
    <Card asChild>
      <section aria-labelledby="devices-heading">
        <CardTitle id="devices-heading">Urządzenia</CardTitle>
        {body}
        <ConfirmDialog
          open={target !== null}
          onOpenChange={(open) => !open && setTarget(null)}
          title="Wylogować to urządzenie?"
          description={`${target?.deviceName ?? 'To urządzenie'} straci dostęp i będzie musiało zalogować się ponownie.`}
          confirmLabel="Wyloguj"
          pendingLabel="Wylogowywanie…"
          pending={revoke.isPending}
          error={revoke.isError ? saveErrorMessage(revoke.error) : null}
          onConfirm={() => {
            if (!target) return
            revoke.mutate(target.id, {
              onSuccess: () => {
                setTarget(null)
                toast.success('Wylogowano urządzenie')
              },
            })
          }}
        />
        <ConfirmDialog
          open={confirmAll}
          onOpenChange={setConfirmAll}
          title="Wylogować wszystkie inne urządzenia?"
          description="Tylko to urządzenie pozostanie zalogowane. Pozostałe będą musiały zalogować się ponownie."
          confirmLabel="Wyloguj wszystkie"
          pendingLabel="Wylogowywanie…"
          pending={revokeOthers.isPending}
          error={revokeOthers.isError ? saveErrorMessage(revokeOthers.error) : null}
          onConfirm={() =>
            revokeOthers.mutate(undefined, {
              onSuccess: () => {
                setConfirmAll(false)
                toast.success('Wylogowano pozostałe urządzenia')
              },
            })
          }
        />
      </section>
    </Card>
  )
}
