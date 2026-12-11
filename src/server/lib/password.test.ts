import { describe, expect, it } from 'vitest'
import { safeStringEqual, timingSafeEqual } from './crypto'
import { hashPassword, PBKDF2_ITERATIONS, verifyPassword } from './password'

describe('password', () => {
  it('hashes in the documented format with salt', async () => {
    const a = await hashPassword('correct horse battery')
    const b = await hashPassword('correct horse battery')
    expect(a).toMatch(new RegExp(`^pbkdf2-sha256\\$${PBKDF2_ITERATIONS}\\$[\\w-]{22}\\$[\\w-]{43}$`))
    expect(a).not.toBe(b)
  })

  it('verifies correct and rejects wrong passwords', async () => {
    const stored = await hashPassword('correct horse battery')
    expect(await verifyPassword('correct horse battery', stored)).toEqual({ valid: true, needsRehash: false })
    expect((await verifyPassword('wrong horse battery!', stored)).valid).toBe(false)
  })

  it('flags rehash when iterations differ', async () => {
    const old = await hashPassword('correct horse battery', 10_000)
    expect(await verifyPassword('correct horse battery', old)).toEqual({ valid: true, needsRehash: true })
  })

  it('rejects malformed stored hashes', async () => {
    expect((await verifyPassword('x', 'garbage')).valid).toBe(false)
    expect((await verifyPassword('x', 'pbkdf2-sha256$abc$aa$bb')).valid).toBe(false)
  })
})

describe('crypto helpers', () => {
  it('timingSafeEqual compares bytes and lengths', () => {
    expect(timingSafeEqual(new Uint8Array([1, 2]), new Uint8Array([1, 2]))).toBe(true)
    expect(timingSafeEqual(new Uint8Array([1, 2]), new Uint8Array([1, 3]))).toBe(false)
    expect(timingSafeEqual(new Uint8Array([1]), new Uint8Array([1, 0]))).toBe(false)
  })

  it('safeStringEqual works for different lengths', async () => {
    expect(await safeStringEqual('abc', 'abc')).toBe(true)
    expect(await safeStringEqual('abc', 'abcd')).toBe(false)
  })
})
