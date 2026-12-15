import { describe, expect, it } from 'vitest'
import { queryKeys } from './queryKeys'
import { shouldPersistQuery } from './persistWhitelist'

const TODAY = '2026-12-11'

describe('shouldPersistQuery', () => {
  it('zapisuje zapytania potrzebne do odczytu offline', () => {
    for (const key of [queryKeys.me, queryKeys.today, queryKeys.habitsList, queryKeys.tasksOpen, queryKeys.tags, queryKeys.notificationSettings]) {
      expect(shouldPersistQuery(key, TODAY)).toBe(true)
    }
  })
  it('cele: tylko bieżące okresy', () => {
    expect(shouldPersistQuery(queryKeys.goalsList('week', '2026-12-07'), TODAY)).toBe(true)
    expect(shouldPersistQuery(queryKeys.goalsList('month', '2026-12-01'), TODAY)).toBe(true)
    expect(shouldPersistQuery(queryKeys.goalsList('day', TODAY), TODAY)).toBe(true)
    expect(shouldPersistQuery(queryKeys.goalsList('week', '2026-11-30'), TODAY)).toBe(false)
  })
  it('kalendarz: tylko zakres obejmujący dziś; projekty i dziennik: listy', () => {
    expect(shouldPersistQuery(queryKeys.calendarRange('2026-12-07', '2026-12-13'), TODAY)).toBe(true)
    expect(shouldPersistQuery(queryKeys.calendarRange('2026-11-30', '2026-12-06'), TODAY)).toBe(false)
    expect(shouldPersistQuery(queryKeys.projectsList, TODAY)).toBe(true)
    expect(shouldPersistQuery(queryKeys.journalList, TODAY)).toBe(true)
  })
  it('Dziś innego dnia nie jest persystowane (offline tylko dla dziś)', () => {
    expect(shouldPersistQuery(queryKeys.todayDay('2026-12-12'), TODAY)).toBe(false)
    expect(shouldPersistQuery(queryKeys.todayDay('2026-12-10'), TODAY)).toBe(false)
  })
  it('pomija statystyki, inne zakresy, szczegóły i stan przeglądarki', () => {
    for (const key of [
      queryKeys.stats('week', '2026-12-07'),
      queryKeys.taskDetail(1),
      queryKeys.habitDetail(1),
      queryKeys.goalDetail(1),
      queryKeys.sessions,
      queryKeys.browserPush,
      queryKeys.icsLink,
    ]) {
      expect(shouldPersistQuery(key, TODAY)).toBe(false)
    }
  })
})
