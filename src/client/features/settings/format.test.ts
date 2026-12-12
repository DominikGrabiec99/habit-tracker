import { describe, expect, it } from 'vitest'
import { formatLastActivity } from './format'

const NOW = new Date('2026-12-12T12:00:00Z') // 13:00 w Warszawie

describe('formatLastActivity', () => {
  it('says “just now” within five minutes', () => {
    expect(formatLastActivity('2026-12-12T11:58:00Z', NOW)).toBe('przed chwilą')
  })
  it('uses Warsaw time for today and yesterday', () => {
    expect(formatLastActivity('2026-12-12T08:30:00Z', NOW)).toBe('dziś, 09:30')
    expect(formatLastActivity('2026-12-11T20:00:00Z', NOW)).toBe('wczoraj, 21:00')
  })
  it('uses a date for older activity', () => {
    expect(formatLastActivity('2026-11-03T10:00:00Z', NOW)).toMatch(/3 lis/)
  })
  it('handles garbage', () => {
    expect(formatLastActivity('nie-data', NOW)).toBe('brak danych')
  })
})
