import { PersistQueryClientProvider } from '@tanstack/react-query-persist-client'
import { createRouter } from '@tanstack/react-router'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { AppRouter } from './AppRouter'
import { clearPersistedCache, persistOptions } from './lib/persistence'
import { registerServiceWorker } from './lib/pwa'
import { queryKeys } from './lib/queryKeys'
import { createQueryClient } from './lib/queryClient'
import { routeTree } from './routeTree.gen'
import './styles/index.css'

const queryClient = createQueryClient(() => {
  // Sesja wygasła w trakcie pracy: guard `_app` odeśle na /login z powrotem na bieżącą stronę.
  queryClient.removeQueries({ queryKey: queryKeys.me })
  void clearPersistedCache()
  void router.invalidate()
})

const router = createRouter({
  routeTree,
  context: { queryClient },
  defaultPreload: 'intent',
  defaultPendingMs: 200,
})

declare module '@tanstack/react-router' {
  interface Register {
    router: typeof router
  }
}

const rootElement = document.getElementById('root')
if (!rootElement) throw new Error('Brak elementu #root')

createRoot(rootElement).render(
  <StrictMode>
    <PersistQueryClientProvider
      client={queryClient}
      persistOptions={persistOptions}
      // Odtworzone dane służą offline i do natychmiastowego pierwszego renderu, ale zawsze są traktowane jako
      // nieaktualne — po starcie aktywne zapytania pobierają świeże dane (offline zostaje to, co w cache).
      onSuccess={() => void queryClient.invalidateQueries()}
    >
      <AppRouter router={router} />
    </PersistQueryClientProvider>
  </StrictMode>,
)

void registerServiceWorker()
