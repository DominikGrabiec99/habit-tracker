import { useQuery } from '@tanstack/react-query'
import { useRouter } from '@tanstack/react-router'
import { useState, type FormEvent } from 'react'
import { Button } from '@/client/components/atoms/Button'
import { PasswordInput } from '@/client/components/molecules/PasswordInput'
import { isApiError } from '@/client/lib/api'
import { safeRedirect } from '@/client/lib/redirect'
import { loginFormSchema } from '@/shared/schemas/auth'
import { InstallHint } from './InstallHint'
import { fieldErrors } from './forms'
import { usePasskeyLoginMutation, usePasswordLoginMutation } from './hooks'
import { isPasskeySupported } from './passkey'
import { setupStatusQueryOptions } from './queries'

export function LoginForm({ redirectTo }: { redirectTo?: string }) {
  const router = useRouter()
  const status = useQuery(setupStatusQueryOptions)
  const passwordLogin = usePasswordLoginMutation()
  const passkeyLogin = usePasskeyLoginMutation()
  const [password, setPassword] = useState('')
  const [fieldError, setFieldError] = useState<string | undefined>()
  const [formError, setFormError] = useState<string | null>(null)
  const [info, setInfo] = useState<string | null>(null)

  const showPasskey = isPasskeySupported() && status.data?.hasPasskey === true
  const busy = passwordLogin.isPending || passkeyLogin.isPending

  const finish = () => {
    router.history.push(safeRedirect(redirectTo))
  }

  const handleError = (error: unknown) => {
    if (!isApiError(error)) return setFormError('Coś poszło nie tak. Spróbuj ponownie.')
    if (error.field === 'password') return setFieldError(error.message)
    setFormError(error.message)
  }

  const onSubmit = (event: FormEvent) => {
    event.preventDefault()
    setFormError(null)
    setInfo(null)
    const parsed = loginFormSchema.safeParse({ password })
    if (!parsed.success) return setFieldError(fieldErrors(parsed.error)['password'])
    setFieldError(undefined)
    passwordLogin.mutate(parsed.data.password, { onSuccess: finish, onError: handleError })
  }

  const onPasskey = () => {
    setFormError(null)
    setInfo(null)
    setFieldError(undefined)
    passkeyLogin.mutate(undefined, {
      onSuccess: (r) => (r.cancelled ? setInfo('Anulowano. Możesz zalogować się hasłem.') : finish()),
      onError: handleError,
    })
  }

  return (
    <div className="flex flex-col gap-4">
      {showPasskey ? (
        <>
          <Button size="lg" className="w-full" onClick={onPasskey} loading={passkeyLogin.isPending} loadingText="Logowanie…" disabled={busy}>
            Zaloguj kluczem dostępu
          </Button>
          <p className="text-center text-sm text-muted-foreground">lub hasłem</p>
        </>
      ) : null}
      <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
        <PasswordInput
          label="Hasło"
          name="password"
          autoComplete="current-password"
          value={password}
          onChange={(e) => {
            setPassword(e.target.value)
            setFieldError(undefined)
          }}
          error={fieldError}
        />
        {info ? (
          <p role="status" className="rounded-ctl bg-secondary px-3.5 py-3 text-[15px] text-secondary-foreground">
            {info}
          </p>
        ) : null}
        {formError ? (
          <p role="alert" className="rounded-ctl bg-warning-bg px-3.5 py-3 text-[15px] text-destructive">
            {formError}
          </p>
        ) : null}
        <Button
          type="submit"
          size="lg"
          className="w-full"
          variant={showPasskey ? 'outline' : 'default'}
          loading={passwordLogin.isPending}
          loadingText="Logowanie…"
          disabled={busy}
        >
          Zaloguj się
        </Button>
      </form>
      <InstallHint />
    </div>
  )
}
