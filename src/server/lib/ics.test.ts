import { describe, expect, it } from 'vitest'
import { buildIcs, escapeIcsText, foldIcsLine } from './ics'

describe('escapeIcsText', () => {
  it('escapes backslash first, then separators and newlines', () => {
    expect(escapeIcsText('a\\b;c,d\ne\r\nf')).toBe('a\\\\b\\;c\\,d\\ne\\nf')
  })
})

describe('foldIcsLine', () => {
  it('leaves short lines alone', () => {
    expect(foldIcsLine('SUMMARY:krótki')).toBe('SUMMARY:krótki')
  })
  it('folds ASCII at 75 octets, continuation lines (including the leading space) at 75 too', () => {
    const folded = foldIcsLine('X'.repeat(200))
    const lines = folded.split('\r\n')
    expect(lines.map((l) => l.length)).toEqual([75, 75, 52])
    expect(folded.replace(/\r\n /g, '')).toBe('X'.repeat(200))
  })
  it('never splits a multibyte character', () => {
    const text = 'ż'.repeat(100)
    const folded = foldIcsLine(text)
    const enc = new TextEncoder()
    for (const line of folded.split('\r\n')) expect(enc.encode(line).length).toBeLessThanOrEqual(75)
    expect(folded.replace(/\r\n /g, '')).toBe(text)
  })
})

describe('buildIcs', () => {
  it('builds an empty calendar with a timezone', () => {
    const text = buildIcs([])
    expect(text).toContain('BEGIN:VTIMEZONE')
    expect(text).not.toContain('BEGIN:VEVENT')
  })
})
