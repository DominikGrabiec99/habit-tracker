import { expect, type Locator, type Page } from '@playwright/test'

/** Dzisiejszy dzień kalendarzowy (YYYY-MM-DD) w strefie Europe/Warsaw. */
export function warsawToday(offsetDays = 0): string {
  const base = new Date(Date.now() + offsetDays * 86_400_000)
  return new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Warsaw' }).format(base)
}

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

/** Minimalna wysokość i szerokość celu dotyku (CLAUDE.md: 44 px). */
export async function expectTouchTarget(locator: Locator, label: string): Promise<void> {
  const box = await locator.boundingBox()
  expect(box, label).not.toBeNull()
  expect(box!.height, `${label} wysokość`).toBeGreaterThanOrEqual(43.5)
  expect(box!.width, `${label} szerokość`).toBeGreaterThanOrEqual(43.5)
}

export const MSG_SAVE_FAILED = 'Nie udało się zapisać, spróbuj ponownie.'
export const MSG_OFFLINE = 'Brak połączenia — nie zapisano zmian.'
