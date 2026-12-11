import { createFileRoute, Outlet, redirect, useRouter } from '@tanstack/react-router'
import { ErrorState } from '@/client/components/organisms/ErrorState'
import { FullScreenLoader } from '@/client/components/organisms/FullScreenLoader'
import { meQueryOptions, setupStatusQueryOptions } from '@/client/features/auth/queries'
import { AppBottomNav } from '@/client/features/navigation/AppBottomNav'
import { isApiError } from '@/client/lib/api'

export const Route = createFileRoute('/_app')({
  beforeLoad: async ({ context, location }) => {
    try {
      await context.queryClient.ensureQueryData(meQueryOptions)
    } catch (error) {
      if (isApiError(error) && error.isUnauthorized) {
        const status = await context.queryClient.fetchQuery(setupStatusQueryOptions)
        if (!status.configured) throw redirect({ to: '/setup' })
        throw redirect({ to: '/login', search: { redirect: location.href } })
      }
      throw error
    }
  },
  pendingComponent: FullScreenLoader,
  pendingMs: 200,
  errorComponent: AppError,
  component: AppLayout,
})

function AppLayout() {
  return (
    <>
      <main className="mx-auto w-full max-w-xl px-4 pb-[calc(env(safe-area-inset-bottom)+6rem)]">
        <Outlet />
      </main>
      <AppBottomNav />
    </>
  )
}

function AppError() {
  const router = useRouter()
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-xl flex-col justify-center px-4">
      <ErrorState message="Nie udało się połączyć z serwerem." onRetry={() => void router.invalidate()} />
    </main>
  )
}
