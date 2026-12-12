import { expect, type Page } from '@playwright/test'

const ORIGIN = { Origin: 'http://localhost:5174' }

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
