import { expect, type Page } from '@playwright/test'
import { warsawToday } from './habit-helpers'

const ORIGIN = { Origin: 'http://localhost:5174' }

/** Poniedziałek tygodnia zawierającego dzień (YYYY-MM-DD). */
export function weekStart(day: string): string {
  const [y, m, d] = day.split('-').map(Number)
  const date = new Date(Date.UTC(y ?? 1970, (m ?? 1) - 1, d ?? 1))
  const dow = (date.getUTCDay() + 6) % 7
  return new Date(date.getTime() - dow * 86_400_000).toISOString().slice(0, 10)
}

export function monthStart(day: string): string {
  return `${day.slice(0, 7)}-01`
}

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

export async function clearPlan(page: Page): Promise<void> {
  const r = await page.request.put(`/api/plan/${warsawToday()}`, { headers: ORIGIN, data: { items: [] } })
  expect(r.ok(), await r.text()).toBe(true)
}
