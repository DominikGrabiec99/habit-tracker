import { useQuery } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'
import { Button } from '@/client/components/atoms/Button'
import { Skeleton } from '@/client/components/atoms/Skeleton'
import { FormField } from '@/client/components/molecules/FormField'
import { ErrorState } from '@/client/components/organisms/ErrorState'
import { useCreateGoal } from '@/client/features/goals/hooks'
import { goalsQueryOptions } from '@/client/features/goals/queries'
import { isApiError } from '@/client/lib/api'
import { goalInputSchema } from '@/shared/schemas/goals'

/** „Cele na przyszły tydzień”: szybkie dodanie (API celów z etapu 4) + podgląd istniejących. */
export function NextWeekGoals({ nextWeekStart }: { nextWeekStart: string }) {
  const query = useQuery(goalsQueryOptions('week', nextWeekStart))
  const create = useCreateGoal()
  const [title, setTitle] = useState('')
  const [error, setError] = useState<string | null>(null)

  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (create.isPending) return
    const parsed = goalInputSchema.safeParse({ title, period: 'week', periodStart: nextWeekStart })
    if (!parsed.success) return setError(parsed.error.issues[0]?.message ?? 'Podaj tytuł celu.')
    setError(null)
    create.mutate(
      { title: parsed.data.title, period: 'week', periodStart: nextWeekStart },
      { onSuccess: () => setTitle('') },
    )
  }
  const serverError = isApiError(create.error) ? (create.error.isNetwork ? 'Brak połączenia z internetem. Spróbuj ponownie.' : create.error.message) : null

  let list
  if (query.isPending) list = <Skeleton role="status" aria-label="Wczytywanie celów" className="h-12 w-full rounded-ctl" />
  else if (!query.data) list = <ErrorState message="Nie udało się wczytać celów." onRetry={() => void query.refetch()} retrying={query.isFetching} />
  else if (query.data.items.length === 0) list = <p className="text-[15px] text-muted-foreground">Nie masz jeszcze celów na przyszły tydzień.</p>
  else {
    list = (
      <ul aria-label="Cele na przyszły tydzień" className="flex flex-col divide-y divide-line">
        {query.data.items.map((g) => (
          <li key={g.id} className="flex min-h-11 items-center py-2 text-[15px] break-words">
            {g.title}
          </li>
        ))}
      </ul>
    )
  }

  return (
    <div className="flex flex-col gap-3">
      {list}
      <form onSubmit={submit} noValidate className="flex flex-col gap-2">
        <FormField
          label="Nowy cel na przyszły tydzień"
          value={title}
          onChange={(e) => {
            setTitle(e.target.value)
            setError(null)
          }}
          error={error ?? serverError ?? undefined}
          placeholder="Np. Trzy treningi"
        />
        <Button type="submit" variant="outline" loading={create.isPending} loadingText="Dodawanie…">
          Dodaj cel
        </Button>
      </form>
    </div>
  )
}
