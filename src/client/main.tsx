import { PersistQueryClientProvider } from '@tanstack/react-query-persist-client'
import { createRouter } from '@tanstack/react-router'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { AppRouter } from './AppRouter'
import { clearPersistedCache, persistOptions } from './lib/persistence'
import { registerServiceWorker } from './lib/pwa'
import { watchSystemTheme } from './lib/theme'
import { createQueryClient } from './lib/queryClient'
import { queryKeys } from './lib/queryKeys'
import { routeTree } from './routeTree.gen'
import './styles/index.css'

let handlingUnauthorized = false
const queryClient = createQueryClient(() => {
  // Sesja wygasła w trakcie pracy: najpierw usuń `me` i przejdź do logowania z powrotem na bieżącą
  // stronę, a dopiero potem wyczyść resztę cache (pamięć i IndexedDB). `clear()` przed nawigacją
  // usuwał zapytania aktywnego ekranu, które od razu pobierały się ponownie, i guard nie przekierowywał.
  if (handlingUnauthorized) return
  handlingUnauthorized = true
  queryClient.removeQueries({ queryKey: queryKeys.me })
  const redirectTo = router.state.location.href
  void router
    .navigate({ to: '/login', search: { redirect: redirectTo }, replace: true })
    .finally(() => {
      queryClient.clear()
      void clearPersistedCache()
      handlingUnauthorized = false
    })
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
watchSystemTheme()
