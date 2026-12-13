import { describe, expect, it } from 'vitest'
import { emptyGoalFormValues, toRawInput, validateGoalForm, valuesFromGoal } from './goalFormModel'
import type { GoalDto } from '@/shared/schemas/goals'

describe('goal form', () => {
  it('starts from the period start of the anchor day', () => {
    expect(emptyGoalFormValues('week', '2026-12-11').periodStart).toBe('2026-12-07')
    expect(emptyGoalFormValues('month', '2026-12-11').periodStart).toBe('2026-12-01')
    expect(emptyGoalFormValues('day', '2026-12-11').periodStart).toBe('2026-12-11')
  })

  it('requires a title and accepts a comma decimal target', () => {
    const base = emptyGoalFormValues('week', '2026-12-11')
    expect(validateGoalForm(base)).toEqual({ errors: { title: 'Podaj tytuł celu.' } })
    const ok = validateGoalForm({ ...base, title: ' Bieg ', targetValue: '12,5', unit: 'km' })
    expect(ok).toMatchObject({ input: { title: 'Bieg', targetValue: 12.5, unit: 'km', source: 'manual', currentValue: 0 } })
  })

  it('rejects non-numeric and non-positive targets', () => {
    const base = { ...emptyGoalFormValues('week', '2026-12-11'), title: 'x' }
    expect(validateGoalForm({ ...base, targetValue: 'abc' })).toHaveProperty('errors.targetValue')
    expect(validateGoalForm({ ...base, targetValue: '0' })).toHaveProperty('errors.targetValue')
  })

  it('habit source requires a habit and a target; ignores parent for months', () => {
    const base = { ...emptyGoalFormValues('month', '2026-12-11'), title: 'x', source: 'habit' as const, parentId: '5' }
    expect(validateGoalForm(base)).toMatchObject({ errors: { habitId: 'Wybierz nawyk.', targetValue: 'Podaj cel liczbowy dla postępu z nawyku.' } })
    expect(toRawInput({ ...base, habitId: '3', targetValue: '4' })).toMatchObject({ parentId: null, habitId: 3, targetValue: 4 })
  })

  it('round-trips a goal DTO into form values', () => {
    const goal: GoalDto = {
      id: 1, title: 'Czytanie', period: 'week', periodStart: '2026-12-07', periodEnd: '2026-12-13', parentId: 2, parentTitle: 'M',
      targetValue: 2.5, unit: 'h', source: 'manual', habitId: null, habitName: null, status: 'todo', value: 1.5, progress: 60, done: false,
      measurable: true, childCount: 0, taskCount: { total: 0, done: 0 },
    }
    expect(valuesFromGoal(goal)).toMatchObject({ parentId: '2', targetValue: '2,5', currentValue: '1,5', unit: 'h' })
  })
})
