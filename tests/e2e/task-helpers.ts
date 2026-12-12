import { expect, type Page } from '@playwright/test'

const ORIGIN = { Origin: 'http://localhost:5174' }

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
