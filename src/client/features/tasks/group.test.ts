import { describe, expect, it } from 'vitest'
import type { TaskDto } from '@/shared/schemas/tasks'
import { groupTasks } from './group'

function task(id: number, date: string | null): TaskDto {
  return {
    id,
    title: `t${id}`,
    date,
    startTime: null,
    durationMin: null,
    priority: 'normal',
    status: 'todo',
    completedAt: null,
    recurrence: null,
    tagIds: [],
    subtaskCount: { total: 0, done: 0 },
    hasNotes: false,
    goalId: null, projectId: null,
    sort: id,
  }
}

describe('groupTasks', () => {
  it('splits into overdue / today / tomorrow / later / undated and skips empty sections', () => {
    const items = [task(1, '2026-12-01'), task(2, '2026-12-11'), task(3, '2026-12-12'), task(4, '2026-12-19'), task(5, null), task(6, '2026-12-11')]
    const sections = groupTasks(items, '2026-12-11')
    expect(sections.map((s) => [s.key, s.title, s.items.map((t) => t.id)])).toEqual([
      ['overdue', 'Zaległe', [1]],
      ['today', 'Dziś', [2, 6]],
      ['tomorrow', 'Jutro', [3]],
      ['later', 'Później', [4]],
      ['undated', 'Bez daty', [5]],
    ])
    expect(groupTasks([task(1, '2026-12-11')], '2026-12-11').map((s) => s.key)).toEqual(['today'])
    expect(groupTasks([], '2026-12-11')).toEqual([])
  })

  it('handles the year boundary for tomorrow', () => {
    expect(groupTasks([task(1, '2027-01-01')], '2026-12-31')[0]?.key).toBe('tomorrow')
  })
})
