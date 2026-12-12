import { afterEach, describe, expect, it, vi } from 'vitest'
import { collectExport } from './exportFile'

afterEach(() => vi.unstubAllGlobals())

describe('collectExport', () => {
  it('składa plik z części core i wszystkich porcji historii', async () => {
    const fetchMock = vi.fn(async (url: string) => {
      const json = (data: unknown) => new Response(JSON.stringify(data), { status: 200 })
      if (url.includes('part=core')) return json({ habits: [{ id: 1 }], settings: { notifications: {} } })
      if (url.includes('after=1%3A2026-01-02')) return json({ items: [{ habitId: 1, date: '2026-01-03' }], next: null })
      return json({ items: [{ habitId: 1, date: '2026-01-01' }, { habitId: 1, date: '2026-01-02' }], next: '1:2026-01-02' })
    })
    vi.stubGlobal('fetch', fetchMock)
    const file = await collectExport()
    expect(file['app']).toBe('habit-tracker')
    expect(file['habits']).toEqual([{ id: 1 }])
    expect((file['habitLogs'] as unknown[]).length).toBe(3)
    expect(fetchMock).toHaveBeenCalledTimes(3)
  })

  it('przy błędzie serwera rzuca ApiError', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 500 })))
    await expect(collectExport()).rejects.toMatchObject({ status: 500 })
  })
})
