import { reviewInputSchema, type Review, type ReviewInput } from '@/shared/schemas/reviews'

export interface ReviewValues {
  wentWell: string
  toImprove: string
}
export type ReviewErrors = Partial<Record<'wentWell' | 'toImprove' | 'form', string>>

export function valuesFromReview(review: Review | null): ReviewValues {
  return { wentWell: review?.wentWell ?? '', toImprove: review?.toImprove ?? '' }
}

export function validateReview(values: ReviewValues): { input: ReviewInput } | { errors: ReviewErrors } {
  const result = reviewInputSchema.safeParse(values)
  if (result.success) return { input: result.data }
  const errors: ReviewErrors = {}
  for (const issue of result.error.issues) {
    const field = issue.path[0]
    if (field === 'wentWell' || field === 'toImprove') errors[field] ??= issue.message
  }
  return { errors }
}
