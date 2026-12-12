import { useQuery } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'
import { Button } from '@/client/components/atoms/Button'
import { Skeleton } from '@/client/components/atoms/Skeleton'
import { ErrorState } from '@/client/components/organisms/ErrorState'
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/client/components/organisms/Sheet'
import { isApiError } from '@/client/lib/api'
import { capitalizeFirst, formatDayLongPl } from '@/client/lib/date'
import type { JournalEntry } from '@/shared/schemas/journal'
import { useSaveJournal } from './hooks'
import { JournalFields } from './JournalFields'
import { validateJournal, valuesFromEntry, type JournalErrors, type JournalValues } from './journalForm'
import { journalEntryQueryOptions } from './queries'

export interface JournalSheetProps {
  /** Dzień wpisu; `null` = zamknięte. */
  date: string | null
  onClose: () => void
}

export function JournalSheet({ date, onClose }: JournalSheetProps) {
  return (
    <Sheet open={date !== null} onOpenChange={(open) => !open && onClose()}>
      <SheetContent>{date ? <JournalSheetBody date={date} onClose={onClose} /> : null}</SheetContent>
    </Sheet>
  )
}

function JournalSheetBody({ date, onClose }: { date: string; onClose: () => void }) {
  const query = useQuery(journalEntryQueryOptions(date))
  // Formularz montujemy po świeżym pobraniu — cache z poprzedniego otwarcia mógłby cofnąć zmiany.
  const fresh = query.data !== undefined && query.isFetchedAfterMount
  return (
    <>
      <SheetHeader>
        <SheetTitle>Wpis z dnia</SheetTitle>
        <SheetDescription>{capitalizeFirst(formatDayLongPl(date))}</SheetDescription>
      </SheetHeader>
      {fresh ? (
        <JournalEditForm date={date} entry={query.data.entry} onClose={onClose} />
      ) : query.isError && !query.isFetching ? (
        <ErrorState
          message={isApiError(query.error) && query.error.isNetwork ? 'Brak połączenia z internetem.' : 'Nie udało się wczytać wpisu.'}
          onRetry={() => void query.refetch()}
          retrying={query.isFetching}
        />
      ) : (
        <div role="status" aria-label="Wczytywanie wpisu" className="flex flex-col gap-4">
          <Skeleton className="h-20 w-full" />
          <Skeleton className="h-20 w-full" />
          <Skeleton className="h-24 w-full" />
        </div>
      )}
    </>
  )
}

function JournalEditForm({ date, entry, onClose }: { date: string; entry: JournalEntry | null; onClose: () => void }) {
  const save = useSaveJournal()
  const [values, setValues] = useState<JournalValues>(() => valuesFromEntry(entry))
  const [errors, setErrors] = useState<JournalErrors>({})
  const serverErrors: JournalErrors = isApiError(save.error)
    ? {
        [save.error.isNetwork ? 'form' : (save.error.field ?? 'form')]: save.error.isNetwork
          ? 'Brak połączenia z internetem. Spróbuj ponownie.'
          : save.error.message,
      }
    : {}

  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (save.isPending) return
    const result = validateJournal(values)
    if ('errors' in result) return setErrors(result.errors)
    setErrors({})
    save.mutate({ date, input: result.input }, { onSuccess: onClose })
  }

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-4">
      <JournalFields
        idPrefix="journal-edit"
        values={values}
        errors={{ ...serverErrors, ...errors }}
        onChange={(next) => {
          setValues((v) => ({ ...v, ...next }))
          setErrors({})
        }}
      />
      {(errors['form'] ?? serverErrors['form']) ? (
        <p role="alert" className="text-sm text-destructive">
          {errors['form'] ?? serverErrors['form']}
        </p>
      ) : null}
      <Button type="submit" size="lg" className="w-full" loading={save.isPending} loadingText="Zapisywanie…">
        Zapisz wpis
      </Button>
    </form>
  )
}
