import { beforeEach, describe, expect, it } from 'vitest'
import { call, resetDb, setupAccount } from '../setup/helpers'

describe('unknown routes', () => {
  beforeEach(resetDb)

  it('returns 401 without a session', async () => {
    const res = await call('/api/nope')
    expect(res.status).toBe(401)
  })

  it('returns 404 with error body for authenticated requests', async () => {
    const cookie = await setupAccount()
    const res = await call('/api/nope', { cookie })
    expect(res.status).toBe(404)
    expect(await res.json()).toEqual({ error: { code: 'NOT_FOUND', message: 'Nie znaleziono.' } })
  })
})
