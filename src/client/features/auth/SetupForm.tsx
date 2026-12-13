import { useNavigate } from '@tanstack/react-router'
import { useState, type FormEvent } from 'react'
import { ScanFace } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/client/components/atoms/Button'
import { Icon } from '@/client/components/atoms/Icon'
import { FormField } from '@/client/components/molecules/FormField'
import { PasswordInput } from '@/client/components/molecules/PasswordInput'
import { isApiError } from '@/client/lib/api'
import { setupFormSchema } from '@/shared/schemas/auth'
import { fieldErrors } from './forms'
import { useSetupMutation } from './hooks'
import { newPasswordFeedback } from './newPasswordFeedback'
import { isPasskeySupported } from './passkey'

type Values = { setupCode: string; password: string; passwordConfirm: string }
type Field = keyof Values

export function SetupForm({ onCreated }: { onCreated: () => void }) {
  const navigate = useNavigate()
  const mutation = useSetupMutation()
  const [values, setValues] = useState<Values>({ setupCode: '', password: '', passwordConfirm: '' })
  const [errors, setErrors] = useState<Partial<Record<Field, string>>>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [touched, setTouched] = useState({ password: false, confirm: false })
  const feedback = newPasswordFeedback(values.password, values.passwordConfirm, touched)

  const set = (field: Field) => (value: string) => {
    setValues((v) => ({ ...v, [field]: value }))
    setErrors((e) => ({ ...e, [field]: undefined }))
  }

  const validateField = (field: Field) => {
    const result = setupFormSchema.safeParse(values)
    const msg = result.success ? undefined : fieldErrors(result.error)[field]
    // Nie pokazujemy błędu „powtórz hasło”, zanim użytkownik zacznie je wpisywać.
    if (field === 'passwordConfirm' && !values.passwordConfirm) return
    setErrors((e) => ({ ...e, [field]: msg }))
  }

  const onSubmit = (event: FormEvent) => {
    event.preventDefault()
    setFormError(null)
    setTouched({ password: true, confirm: true })
    const parsed = setupFormSchema.safeParse(values)
    const live = newPasswordFeedback(values.password, values.passwordConfirm, { password: true, confirm: true })
    if (!parsed.success || live.passwordError || live.confirmError) {
      const schemaErrors = parsed.success ? {} : (fieldErrors(parsed.error) as Partial<Record<Field, string>>)
      setErrors({ ...schemaErrors, password: live.passwordError, passwordConfirm: live.confirmError })
      return
    }
    mutation.mutate(
      { setupCode: parsed.data.setupCode, password: parsed.data.password },
      {
        onSuccess: onCreated,
        onError: (error) => {
          if (!isApiError(error)) return setFormError('Coś poszło nie tak. Spróbuj ponownie.')
          if (error.status === 403) {
            toast.error('Konto jest już skonfigurowane.')
            return void navigate({ to: '/login' })
          }
          if (error.field === 'setupCode' || error.field === 'password') {
            return setErrors((e) => ({ ...e, [error.field as Field]: error.message }))
          }
          setFormError(error.message)
        },
      },
    )
  }

  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
      <FormField
        label="Kod konfiguracji"
        name="setupCode"
        type="text"
        autoComplete="one-time-code"
        autoCapitalize="none"
        autoCorrect="off"
        spellCheck={false}
        value={values.setupCode}
        onChange={(e) => set('setupCode')(e.target.value)}
        onBlur={() => validateField('setupCode')}
        error={errors.setupCode}
        hint="Sekret SETUP_CODE ustawiony na serwerze."
      />
      <PasswordInput
        label="Hasło"
        name="password"
        autoComplete="new-password"
        value={values.password}
        onChange={(e) => set('password')(e.target.value)}
        onBlur={() => setTouched((t) => ({ ...t, password: true }))}
        error={errors.password ?? feedback.passwordError}
        hint={errors.password ?? feedback.passwordError ? undefined : feedback.passwordHint}
      />
      <PasswordInput
        label="Powtórz hasło"
        name="passwordConfirm"
        autoComplete="new-password"
        value={values.passwordConfirm}
        onChange={(e) => set('passwordConfirm')(e.target.value)}
        onBlur={() => setTouched((t) => ({ ...t, confirm: true }))}
        error={errors.passwordConfirm ?? feedback.confirmError}
        hint={errors.passwordConfirm ?? feedback.confirmError ? undefined : feedback.confirmHint}
      />
      {formError ? (
        <p role="alert" className="rounded-ctl bg-warning-bg px-3.5 py-3 text-[15px] text-destructive">
          {formError}
        </p>
      ) : null}
      {isPasskeySupported() ? (
        <div className="flex items-start gap-3 rounded-2xl bg-card p-4">
          <span className="flex size-11 shrink-0 items-center justify-center rounded-ctl bg-secondary text-primary">
            <Icon icon={ScanFace} />
          </span>
          <div>
            <p className="text-[15px] font-semibold">Krok 2: klucz dostępu (opcjonalnie)</p>
            <p className="mt-1 text-[13px] text-muted-foreground">
              Po zapisaniu hasła możesz dodać klucz dostępu (np. Face ID lub odcisk palca) i logować się bez wpisywania hasła. Możesz to
              pominąć.
            </p>
          </div>
        </div>
      ) : null}
      <Button type="submit" size="lg" className="w-full" loading={mutation.isPending} loadingText="Tworzenie konta…">
        Utwórz konto
      </Button>
    </form>
  )
}
