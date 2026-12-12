import { Label } from '@/client/components/atoms/Label'
import { Textarea } from '@/client/components/atoms/Textarea'
import { RatingField } from '@/client/components/molecules/RatingField'
import { JOURNAL_NOTE_MAX } from '@/shared/goals'
import type { JournalErrors, JournalValues } from './journalForm'

/** Nastrój, energia (1–5) i notatka dnia — wspólne dla podsumowania dnia i edycji wpisu w dzienniku. */
export function JournalFields({
  values,
  onChange,
  errors,
  idPrefix,
}: {
  values: JournalValues
  onChange: (next: Partial<JournalValues>) => void
  errors: JournalErrors
  idPrefix: string
}) {
  return (
    <>
      <RatingField label="Nastrój" value={values.mood} onChange={(mood) => onChange({ mood })} lowLabel="słaby" highLabel="świetny" error={errors['mood']} />
      <RatingField label="Energia" value={values.energy} onChange={(energy) => onChange({ energy })} lowLabel="niska" highLabel="wysoka" error={errors['energy']} />
      <div className="flex flex-col gap-1.5">
        <Label htmlFor={`${idPrefix}-note`}>Notatka dnia</Label>
        <Textarea
          id={`${idPrefix}-note`}
          value={values.note}
          maxLength={JOURNAL_NOTE_MAX}
          onChange={(e) => onChange({ note: e.target.value })}
          aria-invalid={errors['note'] ? true : undefined}
          placeholder="Co było dziś ważne?"
        />
        {errors['note'] ? (
          <p role="alert" className="text-sm text-destructive">
            {errors['note']}
          </p>
        ) : null}
      </div>
    </>
  )
}
