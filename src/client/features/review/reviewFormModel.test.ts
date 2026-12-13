import { describe, expect, it } from 'vitest'
import { validateReview, valuesFromReview } from './reviewFormModel'

describe('reviewForm', () => {
  it('maps a missing review to empty values', () => {
    expect(valuesFromReview(null)).toEqual({ wentWell: '', toImprove: '' })
  })
  it('trims text and turns blanks into null', () => {
    expect(validateReview({ wentWell: '  Dobrze ', toImprove: '   ' })).toEqual({ input: { wentWell: 'Dobrze', toImprove: null } })
  })
  it('reports too long text per field', () => {
    const result = validateReview({ wentWell: 'a'.repeat(2001), toImprove: '' })
    expect(result).toHaveProperty('errors.wentWell')
  })
})
