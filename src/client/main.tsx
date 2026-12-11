import { QueryClientProvider } from '@tanstack/react-query'
import { createRouter, RouterProvider } from '@tanstack/react-router'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { queryKeys } from './lib/queryKeys'
import { createQueryClient } from './lib/queryClient'
import { routeTree } from './routeTree.gen'
import './styles/index.css'

const queryClient = createQueryClient(() => {
  // Sesja wygasła w trakcie pracy: guard `_app` odeśle na /login z powrotem na bieżącą stronę.
  queryClient.removeQueries({ queryKey: queryKeys.me })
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
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  </StrictMode>,
)
