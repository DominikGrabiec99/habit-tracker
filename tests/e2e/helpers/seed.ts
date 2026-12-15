import { expect, type Page } from '@playwright/test'

import { monthStart, warsawToday, weekStart } from './date'

const ORIGIN = { Origin: 'http://localhost:5174' }

export interface HabitSeed {
  name: string
  type?: 'bool' | 'quantity'
  schedule?: { type: 'daily' } | { type: 'weekdays'; days: number[] } | { type: 'per_week'; times: number }
  target?: number
  unit?: string
  step?: number
}

/** Tworzy nawyk przez API na sesji zalogowanej strony (przygotowanie danych, nie część testowanej ścieżki). */
export async function seedHabit(page: Page, seed: HabitSeed): Promise<number> {
  const quantity = seed.type === 'quantity'
  const res = await page.request.post('/api/habits', {
    headers: ORIGIN,
    data: {
      type: seed.type ?? 'bool',
      name: seed.name,
      icon: quantity ? 'droplet' : 'book-open',
      color: 'green',
      schedule: seed.schedule ?? { type: 'daily' },
      ...(quantity ? { target: seed.target ?? 2000, unit: seed.unit ?? 'ml', step: seed.step ?? 250 } : {}),
    },
  })
  expect(res.status(), await res.text()).toBe(201)
  return ((await res.json()) as { habit: { id: number } }).habit.id
}

export async function seedLog(page: Page, habitId: number, date: string, body: { status: string } | { value: number }): Promise<void> {
  const res = await page.request.put(`/api/habits/${habitId}/logs/${date}`, { data: body, headers: ORIGIN })
  expect(res.status(), await res.text()).toBeLessThan(300)
}

/** Archiwizuje wszystkie aktywne nawyki — baza e2e jest wspólna dla testów, więc każdy zaczyna od czystej listy. */
export async function clearActiveHabits(page: Page): Promise<void> {
  const res = await page.request.get('/api/habits')
  expect(res.ok()).toBe(true)
  const { active } = (await res.json()) as { active: { id: number }[] }
  for (const h of active) {
    const r = await page.request.post(`/api/habits/${h.id}/archive`, { headers: ORIGIN })
    expect(r.ok(), `${r.status()} ${await r.text()}`).toBe(true)
  }
}


export const MSG_OFFLINE = 'Brak połączenia — nie zapisano zmian.'

export interface GoalSeed {
  title: string
  period?: 'month' | 'week' | 'day'
  periodStart?: string
  parentId?: number | null
  targetValue?: number | null
  unit?: string
  source?: 'manual' | 'habit' | 'tasks'
  habitId?: number | null
  currentValue?: number
}

/** Tworzy cel przez API (domyślnie cel bieżącego tygodnia). Zwraca id. */
export async function seedGoal(page: Page, seed: GoalSeed): Promise<number> {
  const period = seed.period ?? 'week'
  const today = warsawToday()
  const periodStart = seed.periodStart ?? (period === 'day' ? today : period === 'week' ? weekStart(today) : monthStart(today))
  const res = await page.request.post('/api/goals', { headers: ORIGIN, data: { ...seed, period, periodStart } })
  expect(res.status(), await res.text()).toBe(201)
  return ((await res.json()) as { goal: { id: number } }).goal.id
}

export async function deleteGoals(page: Page, ids: number[]): Promise<void> {
  // Najpierw najmłodsze (dzieci), kolejność nie ma znaczenia dla FK (SET NULL), ale 404 jest dopuszczalne.
  for (const id of ids) {
    const r = await page.request.delete(`/api/goals/${id}`, { headers: ORIGIN })
    expect([204, 404]).toContain(r.status())
  }
}

/** Czyści dziennik z okna edycji (dziś − 7 … dziś) — pusty wpis usuwa wiersz. */
export async function clearJournal(page: Page): Promise<void> {
  for (let i = 0; i <= 7; i++) {
    const r = await page.request.put(`/api/journal/${warsawToday(-i)}`, { headers: ORIGIN, data: {} })
    expect(r.ok(), await r.text()).toBe(true)
  }
}

export async function saveJournal(page: Page, date: string, data: { note?: string; mood?: number; energy?: number }): Promise<void> {
  const r = await page.request.put(`/api/journal/${date}`, { headers: ORIGIN, data })
  expect(r.ok(), await r.text()).toBe(true)
}

export async function clearPlan(page: Page, date: string = warsawToday()): Promise<void> {
  const r = await page.request.put(`/api/plan/${date}`, { headers: ORIGIN, data: { items: [] } })
  expect(r.ok(), await r.text()).toBe(true)
}

export interface TaskSeed {
  title: string
  date?: string | null
  startTime?: string | null
  priority?: 'normal' | 'high'
  notes?: string
  tagIds?: number[]
  recurrence?: { type: 'daily' } | { type: 'weekly'; day: number } | { type: 'monthly'; monthDay: number } | null
  subtasks?: string[]
  done?: boolean
}

/** Tworzy zadanie przez API na sesji zalogowanej strony (przygotowanie danych). */
export async function seedTask(page: Page, seed: TaskSeed): Promise<number> {
  const res = await page.request.post('/api/tasks', {
    headers: ORIGIN,
    data: {
      title: seed.title,
      date: seed.date ?? null,
      startTime: seed.startTime ?? null,
      priority: seed.priority ?? 'normal',
      notes: seed.notes ?? null,
      tagIds: seed.tagIds ?? [],
      recurrence: seed.recurrence ?? null,
    },
  })
  expect(res.status(), await res.text()).toBe(201)
  const id = ((await res.json()) as { task: { id: number } }).task.id
  for (const sub of seed.subtasks ?? []) {
    const r = await page.request.post(`/api/tasks/${id}/subtasks`, { headers: ORIGIN, data: { title: sub } })
    expect(r.status(), await r.text()).toBe(201)
  }
  if (seed.done) await setTaskStatus(page, id, 'done')
  return id
}

export async function setTaskStatus(page: Page, id: number, status: 'todo' | 'done'): Promise<void> {
  const r = await page.request.patch(`/api/tasks/${id}/status`, { headers: ORIGIN, data: { status } })
  expect(r.ok(), `${r.status()} ${await r.text()}`).toBe(true)
}

export async function seedTag(page: Page, name: string, color = 'blue'): Promise<number> {
  const res = await page.request.post('/api/tags', { headers: ORIGIN, data: { name, color } })
  expect(res.status(), await res.text()).toBe(201)
  return ((await res.json()) as { tag: { id: number } }).tag.id
}

/** Usuwa wszystkie zadania (otwarte i zrobione) — baza e2e jest wspólna dla testów i projektów. */
export async function clearTasks(page: Page): Promise<void> {
  for (let round = 0; round < 20; round++) {
    const open = await page.request.get('/api/tasks')
    expect(open.ok()).toBe(true)
    const openItems = ((await open.json()) as { items: { id: number }[] }).items
    const ids = openItems.map((t) => t.id)
    let cursor: string | null = null
    do {
      const url: string = cursor ? `/api/tasks/done?cursor=${encodeURIComponent(cursor)}` : '/api/tasks/done'
      const done = await page.request.get(url)
      expect(done.ok()).toBe(true)
      const body = (await done.json()) as { items: { id: number }[]; nextCursor: string | null }
      ids.push(...body.items.map((t) => t.id))
      cursor = body.nextCursor
    } while (cursor)
    if (ids.length === 0) return
    for (const id of ids) {
      const r = await page.request.delete(`/api/tasks/${id}`, { headers: ORIGIN })
      expect([204, 404]).toContain(r.status())
    }
  }
}

export async function clearTags(page: Page): Promise<void> {
  const res = await page.request.get('/api/tags')
  expect(res.ok()).toBe(true)
  for (const tag of ((await res.json()) as { tags: { id: number }[] }).tags) {
    const r = await page.request.delete(`/api/tags/${tag.id}`, { headers: ORIGIN })
    expect([204, 404]).toContain(r.status())
  }
}

/** Usuwa wszystkie projekty — baza e2e jest wspólna dla testów, więc każdy zaczyna od czystej listy. */
export async function clearProjects(page: Page): Promise<void> {
  const res = await page.request.get('/api/projects')
  expect(res.ok()).toBe(true)
  const { items } = (await res.json()) as { items: { id: number }[] }
  for (const p of items) {
    const r = await page.request.delete(`/api/projects/${p.id}`, { headers: ORIGIN })
    expect(r.ok(), `${r.status()} ${await r.text()}`).toBe(true)
  }
}

export async function seedProject(page: Page, name: string, extra: Record<string, unknown> = {}): Promise<number> {
  const res = await page.request.post('/api/projects', { headers: ORIGIN, data: { name, ...extra } })
  expect(res.status(), await res.text()).toBe(201)
  return ((await res.json()) as { project: { id: number } }).project.id
}
