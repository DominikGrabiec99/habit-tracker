import { describe, expect, it } from 'vitest'
import { safeRedirect } from './redirect'

describe('safeRedirect', () => {
  it('allows internal paths', () => {
    expect(safeRedirect('/habits?x=1')).toBe('/habits?x=1')
    expect(safeRedirect('/loginx')).toBe('/loginx')
  })
  it.each(['//evil.com', 'https://evil.com', '/\\evil.com', undefined, 42, '/login', '/login/', '/login/x', '/login?a=1', '/login#x', '/setup', '/setup/x', '/setup?a=1', '/setup#x', '/\\evil.com', '/a\\b', '/\tevil.com', '/a\nb', '/a\rb', '/a\u0000b', '/a\u007fb', 'today'])('falls back for %s', (v) => {
    expect(safeRedirect(v)).toBe('/today')
  })
})
