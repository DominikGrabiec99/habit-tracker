import { describe, expect, it } from 'vitest'
import { moveToTomorrowSchema, recurrenceSchema, tagInputSchema, taskInputSchema } from './tasks'

function firstIssue(input: unknown) {
  const r = taskInputSchema.safeParse(input)
  return r.success ? null : { path: r.error.issues[0]?.path.join('.'), message: r.error.issues[0]?.message }
}

describe('taskInputSchema', () => {
  it('applies defaults and trims', () => {
    expect(taskInputSchema.parse({ title: '  Kup mleko ' })).toEqual({
      title: 'Kup mleko',
      notes: null,
      date: null,
      startTime: null,
      durationMin: null,
      priority: 'normal',
      tagIds: [],
      recurrence: null,
    })
  })

  it('rejects empty title and impossible date', () => {
    expect(firstIssue({ title: '  ' })).toEqual({ path: 'title', message: 'Podaj tytuł zadania.' })
    expect(firstIssue({ title: 'a', date: '2026-02-30' })?.path).toBe('date')
  })

  it('startTime needs a date, duration needs a start time, recurrence needs a date', () => {
    expect(firstIssue({ title: 'a', startTime: '09:30' })).toEqual({ path: 'startTime', message: 'Godzina wymaga daty.' })
    expect(firstIssue({ title: 'a', date: '2026-12-11', durationMin: 30 })?.path).toBe('durationMin')
    expect(firstIssue({ title: 'a', recurrence: { type: 'daily' } })).toEqual({
      path: 'recurrence',
      message: 'Zadanie powtarzane musi mieć datę.',
    })
    expect(taskInputSchema.safeParse({ title: 'a', date: '2026-12-11', startTime: '09:30', durationMin: 30 }).success).toBe(true)
  })

  it('limits tags to 10 unique', () => {
    expect(firstIssue({ title: 'a', tagIds: Array.from({ length: 11 }, (_, i) => i + 1) })?.path).toBe('tagIds')
    expect(firstIssue({ title: 'a', tagIds: [1, 1] })?.path).toBe('tagIds')
  })

  it('rejects wrong time and duration out of range', () => {
    expect(firstIssue({ title: 'a', date: '2026-12-11', startTime: '25:00' })?.path).toBe('startTime')
    expect(firstIssue({ title: 'a', date: '2026-12-11', startTime: '10:00', durationMin: 2 })?.path).toBe('durationMin')
  })
})

describe('recurrenceSchema', () => {
  it('validates each type', () => {
    expect(recurrenceSchema.safeParse({ type: 'weekly', day: 6 }).success).toBe(true)
    expect(recurrenceSchema.safeParse({ type: 'weekly', day: 7 }).success).toBe(false)
    expect(recurrenceSchema.safeParse({ type: 'weekdays', days: [] }).success).toBe(false)
    expect(recurrenceSchema.safeParse({ type: 'monthly', monthDay: 32 }).success).toBe(false)
  })
})

describe('other schemas', () => {
  it('tagInputSchema', () => {
    expect(tagInputSchema.safeParse({ name: ' dom ', color: 'blue' }).data?.name).toBe('dom')
    expect(tagInputSchema.safeParse({ name: 'x'.repeat(21), color: 'blue' }).success).toBe(false)
    expect(tagInputSchema.safeParse({ name: 'dom', color: 'magenta' }).success).toBe(false)
  })

  it('moveToTomorrowSchema defaults the scope', () => {
    expect(moveToTomorrowSchema.parse({}).scope).toBe('today_and_overdue')
  })
})
