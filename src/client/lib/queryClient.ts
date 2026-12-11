import { MutationCache, QueryCache, QueryClient } from '@tanstack/react-query'
import { isApiError } from './api'

function shouldRetry(failureCount: number, error: unknown): boolean {
  if (isApiError(error) && error.status >= 400 && error.status < 500) return false
  return failureCount < 2
}

/** `onUnauthorized` wywoływane, gdy API zwróci UNAUTHORIZED poza zapytaniem `me` (obsługuje je guard). */
export function createQueryClient(onUnauthorized: () => void): QueryClient {
  const handle = (error: unknown) => {
    if (isApiError(error) && error.isUnauthorized) onUnauthorized()
  }
  return new QueryClient({
    queryCache: new QueryCache({
      onError: (error, query) => {
        if (query.queryKey[0] === 'auth' && query.queryKey[1] === 'me') return
        handle(error)
      },
    }),
    mutationCache: new MutationCache({ onError: handle }),
    defaultOptions: {
      queries: { retry: shouldRetry, refetchOnWindowFocus: false, staleTime: 30_000 },
    },
  })
}
