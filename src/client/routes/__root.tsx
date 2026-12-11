import type { QueryClient } from '@tanstack/react-query'
import { createRootRouteWithContext, Link, Outlet } from '@tanstack/react-router'
import { ToastViewport } from '@/client/components/ui/Toast'

export interface RouterContext {
  queryClient: QueryClient
}

export const Route = createRootRouteWithContext<RouterContext>()({
  component: () => (
    <>
      <Outlet />
      <ToastViewport />
    </>
  ),
  notFoundComponent: () => (
    <main className="mx-auto flex min-h-dvh max-w-xl flex-col items-center justify-center gap-4 px-4 text-center">
      <h1 className="font-display text-2xl font-bold">Nie znaleziono strony</h1>
      <Link to="/today" className="inline-flex min-h-11 items-center rounded-ctl px-4 font-semibold text-accent-dark hover:bg-accent-light">
        Wróć do ekranu Dziś
      </Link>
    </main>
  ),
})
