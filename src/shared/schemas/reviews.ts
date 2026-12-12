import { z } from 'zod'
import { addDays, startOfWeek } from '../date'

export const REVIEW_TEXT_MAX = 2000
/** Ile ostatnich tygodni (łącznie z bieżącym) można przeglądać i edytować. */
export const REVIEW_EDIT_WEEKS = 4

const text = (label: string) =>
  z
    .string()
    .trim()
    .max(REVIEW_TEXT_MAX, `${label} może mieć najwyżej ${REVIEW_TEXT_MAX} znaków.`)
    .nullish()
    .transform((v) => (v ? v : null))

export const reviewInputSchema = z.object({ wentWell: text('Pole'), toImprove: text('Pole') })
export type ReviewInput = z.output<typeof reviewInputSchema>
export type ReviewInputRaw = z.input<typeof reviewInputSchema>

export const reviewSchema = z.object({
  weekStart: z.string(),
  wentWell: z.string().nullable(),
  toImprove: z.string().nullable(),
  updatedAt: z.string(),
})
export type Review = z.infer<typeof reviewSchema>
export const reviewResponseSchema = z.object({ review: reviewSchema.nullable() })
export const reviewsListResponseSchema = z.object({ items: z.array(reviewSchema) })

/** Poniedziałek najstarszego edytowalnego tygodnia (dziś − 3 tygodnie). */
export function oldestReviewWeek(today: string): string {
  return addDays(startOfWeek(today), -7 * (REVIEW_EDIT_WEEKS - 1))
}

/** Błąd edycji przeglądu (tylko ostatnie tygodnie) albo `null`; poprawność i „nie przyszły” sprawdza trasa. */
export function reviewEditError(weekStart: string, today: string): string | null {
  if (weekStart < oldestReviewWeek(today)) return `Przegląd można zmieniać tylko z ostatnich ${REVIEW_EDIT_WEEKS} tygodni.`
  return null
}
