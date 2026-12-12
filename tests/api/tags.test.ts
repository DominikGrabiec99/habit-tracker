import { env } from 'cloudflare:workers'
import { beforeEach, describe, expect, it } from 'vitest'
import { call, createTag, createTask, resetDb, setupAccount } from '../setup/helpers'

let cookie: string

beforeEach(async () => {
  await resetDb()
  cookie = await setupAccount()
})

describe('tags API', () => {
  it('returns 401 without a session', async () => {
    expect((await call('/api/tags')).status).toBe(401)
    expect((await call('/api/tags', { body: { name: 'a', color: 'blue' } })).status).toBe(401)
    expect((await call('/api/tags/1', { method: 'PUT', body: { name: 'a', color: 'blue' } })).status).toBe(401)
    expect((await call('/api/tags/1', { method: 'DELETE' })).status).toBe(401)
  })

  it('creates, lists (sorted by name), updates and deletes', async () => {
    const b = await createTag(cookie, 'Zakupy', 'orange')
    await createTag(cookie, 'dom', 'blue')
    const list = (await (await call('/api/tags', { cookie })).json()) as { tags: { name: string }[] }
    expect(list.tags.map((t) => t.name)).toEqual(['dom', 'Zakupy'])

    const put = await call(`/api/tags/${b.id}`, { method: 'PUT', cookie, body: { name: 'Sklep', color: 'teal' } })
    expect(put.status).toBe(200)
    expect(await put.json()).toEqual({ tag: { id: b.id, name: 'Sklep', color: 'teal' } })

    expect((await call(`/api/tags/${b.id}`, { method: 'DELETE', cookie })).status).toBe(204)
    expect((await call(`/api/tags/${b.id}`, { method: 'DELETE', cookie })).status).toBe(404)
    expect((await call(`/api/tags/${b.id}`, { method: 'PUT', cookie, body: { name: 'x', color: 'teal' } })).status).toBe(404)
  })

  it('rejects duplicates regardless of case (400 on name)', async () => {
    const tag = await createTag(cookie, 'Dom', 'blue')
    const res = await call('/api/tags', { cookie, body: { name: ' dom ', color: 'red' } })
    expect(res.status).toBe(400)
    expect(await res.json()).toEqual({ error: { code: 'VALIDATION_ERROR', message: 'Taki tag już istnieje.', field: 'name' } })
    const other = await createTag(cookie, 'Praca', 'red')
    const put = await call(`/api/tags/${other.id}`, { method: 'PUT', cookie, body: { name: 'DOM', color: 'red' } })
    expect(put.status).toBe(400)
    // zmiana koloru własnej nazwy jest dozwolona
    const same = await call(`/api/tags/${tag.id}`, { method: 'PUT', cookie, body: { name: 'DOM', color: 'green' } })
    expect(same.status).toBe(200)
  })

  it('validates name and color', async () => {
    expect((await call('/api/tags', { cookie, body: { name: '  ', color: 'blue' } })).status).toBe(400)
    expect((await call('/api/tags', { cookie, body: { name: 'x'.repeat(21), color: 'blue' } })).status).toBe(400)
    const res = await call('/api/tags', { cookie, body: { name: 'ok', color: 'magenta' } })
    expect(res.status).toBe(400)
    expect(((await res.json()) as { error: { field: string } }).error.field).toBe('color')
  })

  it('limits the number of tags to 50', async () => {
    const values = Array.from({ length: 50 }, (_, i) => `('t${i}', 'blue', '2026-01-01T00:00:00.000Z')`).join(',')
    await env.DB.prepare(`INSERT INTO tags (name, color, created_at) VALUES ${values}`).run()
    const res = await call('/api/tags', { cookie, body: { name: 'jeden za dużo', color: 'blue' } })
    expect(res.status).toBe(400)
    expect(((await res.json()) as { error: { message: string } }).error.message).toContain('50')
  })

  it('deleting a tag removes it from tasks', async () => {
    const tag = await createTag(cookie)
    const task = await createTask(cookie, { tagIds: [tag.id] })
    expect(task.tagIds).toEqual([tag.id])
    await call(`/api/tags/${tag.id}`, { method: 'DELETE', cookie })
    const rows = await env.DB.prepare('SELECT count(*) AS n FROM task_tags').first<{ n: number }>()
    expect(rows?.n).toBe(0)
    const detail = (await (await call(`/api/tasks/${task.id}`, { cookie })).json()) as { task: { tagIds: number[] } }
    expect(detail.task.tagIds).toEqual([])
  })
})
