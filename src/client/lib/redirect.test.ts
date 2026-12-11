import { describe, expect, it } from 'vitest'
import { safeRedirect } from './redirect'

describe('safeRedirect', () => {
  it('allows internal paths', () => {
    expect(safeRedirect('/habits?x=1')).toBe('/habits?x=1')
  })
  it.each(['//evil.com', 'https://evil.com', '/\\evil.com', undefined, 42, '/login', '/setup', 'today'])('falls back for %s', (v) => {
    expect(safeRedirect(v)).toBe('/today')
  })
})
