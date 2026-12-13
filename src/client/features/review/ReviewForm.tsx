import { useState, type FormEvent } from 'react'
import { Button } from '@/client/components/atoms/Button'
import { Label } from '@/client/components/atoms/Label'
import { Textarea } from '@/client/components/atoms/Textarea'
import { isApiError } from '@/client/lib/api'
import { REVIEW_TEXT_MAX, type Review } from '@/shared/schemas/reviews'
import { useSaveReview } from './hooks'
import { validateReview, valuesFromReview, type ReviewErrors, type ReviewValues } from './reviewFormModel'

const FIELDS = [
  { key: 'wentWell', id: 'review-went-well', label: 'Co poszło dobrze', placeholder: 'Np. trzy spacery, skończony projekt…' },
  { key: 'toImprove', id: 'review-to-improve', label: 'Co poprawić', placeholder: 'Np. wcześniej kłaść się spać…' },
] as const

/** Dwa pola tekstowe przeglądu; montowany po świeżym pobraniu przeglądu (klucz = tydzień). */
export function ReviewForm({ weekStart, review }: { weekStart: string; review: Review | null }) {
  const save = useSaveReview()
  const [values, setValues] = useState<ReviewValues>(() => valuesFromReview(review))
  const [errors, setErrors] = useState<ReviewErrors>({})
  const serverError = isApiError(save.error)
    ? save.error.isNetwork
      ? 'Brak połączenia z internetem. Spróbuj ponownie.'
      : save.error.message
    : null

  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (save.isPending) return
    const result = validateReview(values)
    if ('errors' in result) return setErrors(result.errors)
    setErrors({})
    save.mutate({ weekStart, input: result.input })
  }

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-4">
      {FIELDS.map((f) => {
        const error = errors[f.key]
        return (
          <div key={f.key} className="flex flex-col gap-1.5">
            <Label htmlFor={f.id}>{f.label}</Label>
            <Textarea
              id={f.id}
              value={values[f.key]}
              placeholder={f.placeholder}
              // Zapas ponad limit celowo: wklejony dłuższy tekst nie jest po cichu ucinany — walidacja (validateReview)
              // pokazuje błąd „za długie”, a twardy maxLength chroni tylko przed wklejeniem ogromnego tekstu.
              maxLength={REVIEW_TEXT_MAX + 200}
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? `${f.id}-error` : undefined}
              onChange={(e) => {
                setValues((v) => ({ ...v, [f.key]: e.target.value }))
                setErrors({})
              }}
            />
            {error ? (
              <p id={`${f.id}-error`} role="alert" className="text-sm text-destructive">
                {error}
              </p>
            ) : null}
          </div>
        )
      })}
      {serverError ? (
        <p role="alert" className="text-sm text-destructive">
          {serverError}
        </p>
      ) : null}
      <Button type="submit" size="lg" className="w-full" loading={save.isPending} loadingText="Zapisywanie…">
        Zapisz przegląd
      </Button>
    </form>
  )
}
