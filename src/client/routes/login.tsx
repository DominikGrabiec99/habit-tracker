import { createFileRoute, redirect } from '@tanstack/react-router'
import { AuthLayout } from '@/client/features/auth/AuthLayout'
import { LoginForm } from '@/client/features/auth/LoginForm'
import { meQueryOptions, setupStatusQueryOptions } from '@/client/features/auth/queries'
import { isApiError } from '@/client/lib/api'
import { safeRedirect } from '@/client/lib/redirect'

export const Route = createFileRoute('/login')({
  validateSearch: (search: Record<string, unknown>): { redirect?: string } =>
    typeof search['redirect'] === 'string' ? { redirect: search['redirect'] } : {},
  beforeLoad: async ({ context, search }) => {
    const status = await context.queryClient.fetchQuery(setupStatusQueryOptions)
    if (!status.configured) throw redirect({ to: '/setup' })
    try {
      await context.queryClient.ensureQueryData(meQueryOptions)
    } catch (error) {
      if (isApiError(error) && error.isUnauthorized) return
      throw error
    }
    throw redirect({ href: safeRedirect(search.redirect) })
  },
  component: LoginPage,
})

function LoginPage() {
  const { redirect: redirectTo } = Route.useSearch()
  return (
    <AuthLayout title="Logowanie" subtitle="Zaloguj się, aby zobaczyć swoje nawyki i plan dnia.">
      <LoginForm redirectTo={redirectTo} />
    </AuthLayout>
  )
}
