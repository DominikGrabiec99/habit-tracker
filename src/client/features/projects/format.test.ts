import { describe, expect, it } from 'vitest'
import { formatProjectCounts, isMilestoneOverdue } from './format'

describe('formatProjectCounts', () => {
  it('describes an empty project', () => {
    expect(formatProjectCounts({ tasksDone: 0, tasksTotal: 0 })).toBe('Brak zadań')
  })
  it('describes done out of total', () => {
    expect(formatProjectCounts({ tasksDone: 3, tasksTotal: 5 })).toBe('3 z 5 zadań')
    expect(formatProjectCounts({ tasksDone: 0, tasksTotal: 1 })).toBe('0 z 1 zadania')
  })
})

describe('isMilestoneOverdue', () => {
  it('is overdue only when open with a past due date', () => {
    expect(isMilestoneOverdue({ dueDate: '2026-12-01', done: false }, '2026-12-12')).toBe(true)
    expect(isMilestoneOverdue({ dueDate: '2026-12-01', done: true }, '2026-12-12')).toBe(false)
    expect(isMilestoneOverdue({ dueDate: '2026-12-12', done: false }, '2026-12-12')).toBe(false)
    expect(isMilestoneOverdue({ dueDate: null, done: false }, '2026-12-12')).toBe(false)
  })
})
