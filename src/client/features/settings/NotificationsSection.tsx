import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/client/components/atoms/Button'
import { Skeleton } from '@/client/components/atoms/Skeleton'
import { Card, CardDescription, CardTitle } from '@/client/components/molecules/Card'
import { ErrorState } from '@/client/components/organisms/ErrorState'
import { isApiError } from '@/client/lib/api'
import { MSG_OFFLINE, saveErrorMessage } from '@/client/lib/messages'
import {
  localPushQueryOptions,
  notificationSettingsQueryOptions,
  pushStateQueryOptions,
  useDisablePush,
  useEnablePush,
  useSaveNotificationSettings,
  useSendTestPush,
} from './hooks'
import { NotificationPrefs } from './NotificationPrefs'
import { currentPermission, pushSupport, type PermissionState } from './push'

const dateFormat = new Intl.DateTimeFormat('pl-PL', { timeZone: 'Europe/Warsaw', day: 'numeric', month: 'short', year: 'numeric' })

function formatAdded(iso: string): string {
  return dateFormat.format(new Date(iso))
}

/** Ustawienia → „Powiadomienia”: zgoda i subskrypcja tego urządzenia, typy powiadomień, test, lista urządzeń. */
export function NotificationsSection() {
  const state = useQuery(pushStateQueryOptions)
  const settings = useQuery(notificationSettingsQueryOptions)
  const local = useQuery(localPushQueryOptions)
  const [permission, setPermission] = useState<PermissionState>(currentPermission)
  const enable = useEnablePush(state.data?.publicKey ?? null)
  const disable = useDisablePush()
  const test = useSendTestPush()
  const save = useSaveNotificationSettings()
  const support = pushSupport()
  const localEndpoint = local.data ?? null
  const subscribed = localEndpoint !== null && (state.data?.devices.some((d) => d.endpoint === localEndpoint) ?? false)
  const devices = state.data?.devices ?? []

  const onEnable = () =>
    enable.mutate(undefined, {
      onSuccess: ({ permission: result }) => {
        setPermission(result)
        if (result === 'granted') toast.success('Powiadomienia włączone na tym urządzeniu')
      },
      onError: (e) => toast.error(isApiError(e) && e.isNetwork ? MSG_OFFLINE : 'Nie udało się włączyć powiadomień. Spróbuj ponownie.'),
    })

  const onDisable = () => {
    if (!localEndpoint) return
    disable.mutate(localEndpoint, {
      onSuccess: () => toast.success('Powiadomienia wyłączone na tym urządzeniu'),
      onError: (e) => toast.error(saveErrorMessage(e)),
    })
  }

  const onTest = () =>
    test.mutate(undefined, {
      onSuccess: (r) =>
        r.sent > 0 ? toast.success('Wysłano testowe powiadomienie') : toast.error('Nie udało się dostarczyć powiadomienia. Spróbuj ponownie.'),
      onError: (e) => toast.error(isApiError(e) && !e.isNetwork ? e.message : saveErrorMessage(e)),
    })

  let access
  if (state.isPending) {
    access = (
      <div role="status" aria-label="Wczytywanie ustawień powiadomień" className="flex flex-col gap-3">
        <Skeleton className="h-11 w-full" />
        <Skeleton className="h-11 w-full" />
      </div>
    )
  } else if (state.isError) {
    access = (
      <ErrorState
        message={isApiError(state.error) && state.error.isNetwork ? 'Brak połączenia z internetem.' : 'Nie udało się wczytać ustawień powiadomień.'}
        onRetry={() => void state.refetch()}
        retrying={state.isFetching}
      />
    )
  } else if (support === 'needs-install') {
    access = (
      <p className="rounded-ctl bg-accent-light px-3 py-2 text-[15px]">
        Zainstaluj aplikację na ekranie początkowym, aby włączyć powiadomienia. W Safari: Udostępnij → Do ekranu początkowego.
      </p>
    )
  } else if (support === 'unsupported') {
    access = <CardDescription>Ta przeglądarka nie obsługuje powiadomień push.</CardDescription>
  } else if (!state.data.publicKey) {
    access = <CardDescription>Powiadomienia nie są jeszcze skonfigurowane na serwerze.</CardDescription>
  } else if (permission === 'denied' && !subscribed) {
    access = (
      <p role="status" className="rounded-ctl bg-warning-bg px-3 py-2 text-[15px] text-warning">
        Powiadomienia są zablokowane w przeglądarce. Odblokuj je w ustawieniach witryny (ikona kłódki przy adresie albo Ustawienia systemu → Powiadomienia),
        a potem wróć tutaj.
      </p>
    )
  } else if (subscribed) {
    access = (
      <>
        <p role="status" className="rounded-ctl bg-accent-light px-3 py-2 text-[15px]">
          Powiadomienia są włączone na tym urządzeniu.
        </p>
        <Button variant="outline" onClick={onDisable} loading={disable.isPending} loadingText="Wyłączanie…">
          Wyłącz na tym urządzeniu
        </Button>
      </>
    )
  } else {
    access = (
      <>
        <CardDescription>Dostaniesz przypomnienia o nawykach i plan dnia. Przeglądarka zapyta o zgodę dopiero po kliknięciu.</CardDescription>
        <Button onClick={onEnable} loading={enable.isPending} loadingText="Włączanie…">
          Włącz powiadomienia
        </Button>
      </>
    )
  }

  let prefs
  if (settings.isError && !settings.data) {
    prefs = <ErrorState message="Nie udało się wczytać ustawień powiadomień." onRetry={() => void settings.refetch()} retrying={settings.isFetching} />
  } else if (settings.data) {
    prefs = (
      <NotificationPrefs value={settings.data} onChange={(next) => save.mutate(next, { onError: (e) => toast.error(saveErrorMessage(e)) })} />
    )
  } else {
    prefs = <Skeleton role="status" aria-label="Wczytywanie przełączników" className="h-24 w-full" />
  }

  return (
    <Card asChild>
      <section aria-labelledby="notifications-heading">
        <CardTitle id="notifications-heading">Powiadomienia</CardTitle>
        {access}
        {state.data ? (
          <>
            {prefs}
            <Button variant="outline" onClick={onTest} disabled={devices.length === 0} loading={test.isPending} loadingText="Wysyłanie…">
              Wyślij testowe powiadomienie
            </Button>
            <div className="flex flex-col gap-1.5">
              <h3 className="text-[15px] font-semibold">Urządzenia z powiadomieniami</h3>
              {devices.length === 0 ? (
                <p className="text-sm text-muted-foreground">Brak urządzeń. Włącz powiadomienia na tym urządzeniu.</p>
              ) : (
                <ul className="flex flex-col divide-y divide-line">
                  {devices.map((d) => (
                    <li key={d.endpoint} className="flex min-h-11 flex-col justify-center py-1.5 text-[15px]">
                      <span className="font-medium">
                        {d.deviceName ?? 'Urządzenie'}
                        {d.endpoint === localEndpoint ? ' (to urządzenie)' : ''}
                      </span>
                      <span className="text-sm text-muted-foreground">Dodano {formatAdded(d.createdAt)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </>
        ) : null}
      </section>
    </Card>
  )
}
