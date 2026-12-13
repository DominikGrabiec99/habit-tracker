import { describe, expect, it } from 'vitest'
import { pluralPl } from './plural'

describe('pluralPl', () => {
  it('handles 1, 2–4, 5+, teens and 22', () => {
    const f = (n: number) => pluralPl(n, 'zadanie', 'zadania', 'zadań')
    expect([0, 1, 2, 4, 5, 12, 14, 22, 25].map(f)).toEqual(['zadań', 'zadanie', 'zadania', 'zadania', 'zadań', 'zadań', 'zadań', 'zadania', 'zadań'])
  })
})
