import { describe, expect, it } from 'vitest'
import { buildIcs, escapeIcsText, foldIcsLine, ICS_NOTES_MAX, truncateNotes } from './ics'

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

describe('truncateNotes', () => {
  it('leaves notes up to the limit untouched', () => {
    const notes = 'a'.repeat(ICS_NOTES_MAX)
    expect(truncateNotes(notes)).toBe(notes)
  })
  it('cuts longer notes to the limit with an ellipsis, without splitting surrogate pairs', () => {
    const out = truncateNotes('😀'.repeat(ICS_NOTES_MAX + 50))
    expect(Array.from(out)).toHaveLength(ICS_NOTES_MAX)
    expect(out.endsWith('…')).toBe(true)
    expect(out).not.toMatch(/[\ud800-\udbff](?![\udc00-\udfff])/)
  })
  it('is applied to DESCRIPTION in the generated calendar', () => {
    const ics = buildIcs([
      { id: 1, title: 'Zadanie', notes: 'n'.repeat(5000), date: '2026-12-11', startTime: null, durationMin: null, status: 'todo', updatedAt: '2026-12-11T10:00:00.000Z' },
    ])
    expect(ics.replace(/\r\n /g, '')).toContain(`DESCRIPTION:${'n'.repeat(ICS_NOTES_MAX - 1)}…`)
    expect(ics.length).toBeLessThan(2000)
  })
})
