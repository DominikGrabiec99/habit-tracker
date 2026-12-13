import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { dismissProgression, isProgressionDismissed } from './progression'

const store = new Map<string, string>()

beforeEach(() => {
  store.clear()
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
  })
})
afterEach(() => vi.unstubAllGlobals())

describe('progression dismissal', () => {
  it('is not dismissed by default', () => {
    expect(isProgressionDismissed(1, '2026-12-13')).toBe(false)
  })

  it('stays dismissed for 14 days, per habit', () => {
    dismissProgression(1, '2026-12-13')
    expect(isProgressionDismissed(1, '2026-12-13')).toBe(true)
    expect(isProgressionDismissed(1, '2026-12-27')).toBe(true)
    expect(isProgressionDismissed(1, '2026-12-28')).toBe(false)
    expect(isProgressionDismissed(2, '2026-12-13')).toBe(false)
  })

  it('ignores corrupted values and survives a throwing localStorage', () => {
    store.set('ht-progression-dismissed:1', 'abc')
    expect(isProgressionDismissed(1, '2026-12-13')).toBe(false)
    vi.stubGlobal('localStorage', {
      getItem: () => {
        throw new Error('blocked')
      },
      setItem: () => {
        throw new Error('blocked')
      },
    })
    expect(isProgressionDismissed(1, '2026-12-13')).toBe(false)
    expect(() => dismissProgression(1, '2026-12-13')).not.toThrow()
  })
})
