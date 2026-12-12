import { useQuery } from '@tanstack/react-query'
import { useRef, useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/client/components/atoms/Button'
import { Input } from '@/client/components/atoms/Input'
import { Label } from '@/client/components/atoms/Label'
import { Skeleton } from '@/client/components/atoms/Skeleton'
import { Card, CardDescription, CardTitle } from '@/client/components/molecules/Card'
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/client/components/organisms/AlertDialog'
import { ErrorState } from '@/client/components/organisms/ErrorState'
import { isApiError } from '@/client/lib/api'
import { saveErrorMessage } from '@/client/lib/messages'
import { icsLinkQueryOptions, useRotateIcsLink } from './hooks'

/** „Kalendarz w telefonie”: subskrypcja .ics (utwórz / kopiuj / wygeneruj nowy link). */
export function IcsSection() {
  const query = useQuery(icsLinkQueryOptions)
  const rotate = useRotateIcsLink()
  const [confirmOpen, setConfirmOpen] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)
  const url = query.data?.url ?? null

  const create = () =>
    rotate.mutate(undefined, {
      onSuccess: () => toast.success('Utworzono link do kalendarza'),
      onError: (e) => toast.error(saveErrorMessage(e)),
    })

  const copy = async () => {
    if (!url) return
    try {
      await navigator.clipboard.writeText(url)
      toast.success('Skopiowano link')
    } catch {
      // Brak dostępu do schowka (np. HTTP) — zaznaczamy pole, żeby można było skopiować ręcznie.
      inputRef.current?.select()
      toast.error('Nie udało się skopiować — zaznaczono link, skopiuj go ręcznie.')
    }
  }

  const regenerate = () =>
    rotate.mutate(undefined, {
      onSuccess: () => {
        setConfirmOpen(false)
        toast.success('Wygenerowano nowy link. Stary przestał działać.')
      },
    })

  let body
  if (query.isPending) {
    body = (
      <div role="status" aria-label="Wczytywanie linku do kalendarza" className="flex flex-col gap-3">
        <Skeleton className="h-11 w-full" />
        <Skeleton className="h-11 w-full" />
      </div>
    )
  } else if (query.isError) {
    body = (
      <ErrorState
        message={isApiError(query.error) && query.error.isNetwork ? 'Brak połączenia z internetem.' : 'Nie udało się wczytać linku do kalendarza.'}
        onRetry={() => void query.refetch()}
        retrying={query.isFetching}
      />
    )
  } else if (!url) {
    body = (
      <>
        <CardDescription>Utwórz prywatny link, a zadania z datą pojawią się w Kalendarzu iPhone’a albo Google.</CardDescription>
        <Button loading={rotate.isPending} loadingText="Tworzenie…" onClick={create}>
          Utwórz link
        </Button>
      </>
    )
  } else {
    body = (
      <>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="ics-url">Link do kalendarza</Label>
          <Input id="ics-url" ref={inputRef} readOnly value={url} onFocus={(e) => e.currentTarget.select()} />
          <p className="text-sm text-muted-foreground">Każdy, kto ma ten link, widzi Twoje zadania. Nie udostępniaj go.</p>
        </div>
        <div className="flex flex-col gap-2">
          <Button onClick={() => void copy()}>Kopiuj link</Button>
          <Button variant="outline" onClick={() => setConfirmOpen(true)}>
            Wygeneruj nowy link
          </Button>
        </div>
        <AlertDialog
          open={confirmOpen}
          onOpenChange={(next) => {
            if (rotate.isPending) return
            setConfirmOpen(next)
            if (next) rotate.reset()
          }}
        >
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Wygenerować nowy link?</AlertDialogTitle>
              <AlertDialogDescription>
                Dotychczasowy link przestanie działać — kalendarz w telefonie trzeba będzie zasubskrybować ponownie z nowym adresem.
              </AlertDialogDescription>
            </AlertDialogHeader>
            {rotate.isError ? (
              <p role="alert" className="text-[15px] text-destructive">
                {saveErrorMessage(rotate.error)}
              </p>
            ) : null}
            <AlertDialogFooter>
              <AlertDialogCancel disabled={rotate.isPending}>Anuluj</AlertDialogCancel>
              <Button
                variant="destructive"
                loading={rotate.isPending}
                loadingText="Generowanie…"
                onClick={(e) => {
                  e.preventDefault()
                  regenerate()
                }}
              >
                Wygeneruj nowy
              </Button>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </>
    )
  }

  return (
    <Card asChild>
      <section aria-labelledby="ics-heading">
        <CardTitle id="ics-heading">Kalendarz w telefonie</CardTitle>
        {body}
        <details className="rounded-ctl border border-line px-3 py-1 text-[15px]">
          <summary className="min-h-11 cursor-pointer py-3 font-semibold">Jak dodać kalendarz</summary>
          <div className="flex flex-col gap-3 pb-3">
            <div>
              <h3 className="font-semibold">iPhone</h3>
              <p className="text-muted-foreground">Ustawienia → Kalendarz → Konta → Dodaj konto → Inne → Dodaj subskrybowany kalendarz, wklej link i zapisz.</p>
            </div>
            <div>
              <h3 className="font-semibold">Google Calendar</h3>
              <p className="text-muted-foreground">Na komputerze: Inne kalendarze (+) → Z adresu URL, wklej link i wybierz „Dodaj kalendarz”.</p>
            </div>
            <p className="text-muted-foreground">Kalendarz odświeża się sam, ale zwykle z opóźnieniem (nawet kilka godzin). W kalendarzu są zadania z datą z ostatnich 30 i najbliższych 180 dni; powtarzane zadania pokazują tylko istniejące wystąpienia.</p>
          </div>
        </details>
      </section>
    </Card>
  )
}
