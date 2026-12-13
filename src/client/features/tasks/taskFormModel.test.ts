import { describe, expect, it } from 'vitest'
import { emptyTaskFormValues, suggestRecurrence, toRawInput, validateTaskForm } from './taskFormModel'

describe('taskForm', () => {
  it('validates with the shared schema (title, time without date)', () => {
    const empty = validateTaskForm(emptyTaskFormValues())
    expect('errors' in empty && empty.errors['title']).toBe('Podaj tytuł zadania.')
    const noDate = validateTaskForm(emptyTaskFormValues({ title: 'a', startTime: '09:30' }))
    expect('errors' in noDate && noDate.errors['startTime']).toBe('Godzina wymaga daty.')
    const ok = validateTaskForm(emptyTaskFormValues({ title: ' a ', date: '2026-12-11', startTime: '09:30', durationMin: '45' }))
    expect('input' in ok && ok.input).toMatchObject({ title: 'a', startTime: '09:30', durationMin: 45 })
  })

  it('suggests weekly day and month day from the date', () => {
    const base = emptyTaskFormValues({ date: '2026-12-11' }) // piątek
    expect(suggestRecurrence(base, 'weekly').weeklyDay).toBe(4)
    expect(suggestRecurrence(base, 'monthly').monthDay).toBe(11)
    expect(suggestRecurrence(emptyTaskFormValues(), 'monthly').monthDay).toBe(1)
  })

  it('maps recurrence kinds to raw rules', () => {
    expect(toRawInput(emptyTaskFormValues({ recurrence: 'weekdays', weekdays: [0, 2] })).recurrence).toEqual({ type: 'weekdays', days: [0, 2] })
    expect(toRawInput(emptyTaskFormValues()).recurrence).toBeNull()
  })
})
