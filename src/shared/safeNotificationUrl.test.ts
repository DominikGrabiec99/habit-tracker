import { describe, expect, it } from 'vitest'
import { safeNotificationUrl } from './safeNotificationUrl'

const ORIGIN = 'https://habit.test'

describe('safeNotificationUrl', () => {
  it.each(['//evil.com', '/.//evil.com', '/..//evil.com', '/a/..//evil.com', '/%2e//evil.com', '/\\evil.com', 'https://evil.com', 'javascript:alert(1)', '', undefined, 42])('rejects %s', (raw) => {
    expect(safeNotificationUrl(raw, ORIGIN)).toBe('/today')
  })
  it('keeps same-origin paths', () => {
    expect(safeNotificationUrl('/today?summary=1', ORIGIN)).toBe('/today?summary=1')
    expect(safeNotificationUrl('/review', ORIGIN)).toBe('/review')
  })
})
