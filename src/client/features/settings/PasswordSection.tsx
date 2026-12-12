import { useState, type FormEvent } from 'react'
import { toast } from 'sonner'
import { Button } from '@/client/components/atoms/Button'
import { Card, CardDescription, CardTitle } from '@/client/components/molecules/Card'
import { PasswordInput } from '@/client/components/molecules/PasswordInput'
import { isApiError } from '@/client/lib/api'
import { changePasswordFormSchema } from '@/shared/schemas/auth'
import { useChangePassword } from './hooks'

type Field = 'currentPassword' | 'newPassword' | 'newPasswordConfirm'
const EMPTY = { currentPassword: '', newPassword: '', newPasswordConfirm: '' }

/** Ustawienia → „Zmiana hasła”: obecne + nowe (+ powtórz); po zmianie inne sesje są wylogowywane. */
export function PasswordSection() {
  const change = useChangePassword()
  const [values, setValues] = useState(EMPTY)
  const [errors, setErrors] = useState<Partial<Record<Field | 'form', string>>>({})

  const set = (field: Field) => (value: string) => {
    setValues((v) => ({ ...v, [field]: value }))
    setErrors((e) => ({ ...e, [field]: undefined, form: undefined }))
  }

  const onSubmit = (event: FormEvent) => {
    event.preventDefault()
    if (change.isPending) return
    const parsed = changePasswordFormSchema.safeParse(values)
    if (!parsed.success) {
      const next: Partial<Record<Field, string>> = {}
      for (const issue of parsed.error.issues) {
        const key = issue.path.map(String).join('.') as Field
        next[key] ??= issue.message
      }
      setErrors(next)
      return
    }
    setErrors({})
    change.mutate(
      { currentPassword: parsed.data.currentPassword, newPassword: parsed.data.newPassword },
      {
        onSuccess: () => {
          setValues(EMPTY)
          toast.success('Hasło zmienione. Pozostałe urządzenia zostały wylogowane.')
        },
        onError: (error) => {
          if (!isApiError(error)) return setErrors({ form: 'Coś poszło nie tak. Spróbuj ponownie.' })
          if (error.isNetwork) return setErrors({ form: 'Brak połączenia z internetem. Spróbuj ponownie.' })
          if (error.field === 'currentPassword' || error.field === 'newPassword') return setErrors({ [error.field]: error.message })
          setErrors({ form: error.message })
        },
      },
    )
  }

  return (
    <Card asChild>
      <section aria-labelledby="password-heading">
        <CardTitle id="password-heading">Zmiana hasła</CardTitle>
        <CardDescription>Po zmianie hasła pozostałe urządzenia zostaną wylogowane.</CardDescription>
        <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
          <PasswordInput
            label="Obecne hasło"
            name="currentPassword"
            autoComplete="current-password"
            value={values.currentPassword}
            onChange={(e) => set('currentPassword')(e.target.value)}
            error={errors.currentPassword}
          />
          <PasswordInput
            label="Nowe hasło"
            name="newPassword"
            autoComplete="new-password"
            value={values.newPassword}
            onChange={(e) => set('newPassword')(e.target.value)}
            error={errors.newPassword}
            hint="Co najmniej 12 znaków"
          />
          <PasswordInput
            label="Powtórz nowe hasło"
            name="newPasswordConfirm"
            autoComplete="new-password"
            value={values.newPasswordConfirm}
            onChange={(e) => set('newPasswordConfirm')(e.target.value)}
            error={errors.newPasswordConfirm}
          />
          {errors.form ? (
            <p role="alert" className="rounded-ctl bg-warning-bg px-3.5 py-3 text-[15px] text-destructive">
              {errors.form}
            </p>
          ) : null}
          <Button type="submit" loading={change.isPending} loadingText="Zmienianie hasła…">
            Zmień hasło
          </Button>
        </form>
      </section>
    </Card>
  )
}
