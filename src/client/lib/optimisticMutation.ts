import type { QueryClient, QueryKey } from '@tanstack/react-query'
import { toast } from 'sonner'

export interface OptimisticMutationConfig<TVars, TSnapshot> {
  queryClient: QueryClient
  /** Klucz mutacji — odświeżenie po zakończeniu tylko, gdy to ostatnia trwająca mutacja z tym kluczem. */
  mutationKey?: readonly unknown[]
  /** Zapytania, których trwające pobieranie anulujemy przed zmianą cache. */
  cancel: readonly QueryKey[]
  /** Stan sprzed zmiany; `undefined` = nie ma do czego wracać (rollback pominięty). */
  snapshot: (vars: TVars) => TSnapshot | undefined
  /** Optymistyczna zmiana cache (wywoływana zawsze, snapshot może być `undefined`). */
  apply: (vars: TVars, snapshot: TSnapshot | undefined) => void
  rollback: (vars: TVars, snapshot: TSnapshot) => void
  /** Rollback tylko, gdy nasza zmiana jest nadal widoczna (nie nadpisał jej późniejszy zapis). */
  isApplied?: (vars: TVars, snapshot: TSnapshot) => boolean
  /** Komunikat toastu błędu; brak = bez toasta. */
  errorMessage?: (error: unknown) => string
  /** Odświeżenie danych z serwera po zakończeniu (sukces lub błąd). */
  invalidate: () => unknown
  /** Zawsze po zakończeniu, bez bramki `isMutating`. */
  settled?: (vars: TVars) => void
}

/**
 * Wzorzec: cancel → snapshot → apply → (błąd) rollback + toast → (koniec) invalidate.
 * Zwraca `onMutate`/`onError`/`onSettled` do rozwinięcia w `useMutation`.
 */
export function optimisticMutation<TVars, TSnapshot>(config: OptimisticMutationConfig<TVars, TSnapshot>) {
  const { queryClient: qc } = config
  return {
    onMutate: async (vars: TVars): Promise<{ snapshot: TSnapshot | undefined }> => {
      for (const queryKey of config.cancel) await qc.cancelQueries({ queryKey })
      const snapshot = config.snapshot(vars)
      config.apply(vars, snapshot)
      return { snapshot }
    },
    onError: (error: unknown, vars: TVars, context: { snapshot: TSnapshot | undefined } | undefined) => {
      const snapshot = context?.snapshot
      if (snapshot !== undefined && (config.isApplied?.(vars, snapshot) ?? true)) config.rollback(vars, snapshot)
      if (config.errorMessage) toast.error(config.errorMessage(error))
    },
    onSettled: (_data: unknown, _error: unknown, vars: TVars) => {
      config.settled?.(vars)
      if (config.mutationKey === undefined || qc.isMutating({ mutationKey: config.mutationKey }) === 1) void config.invalidate()
    },
  }
}
