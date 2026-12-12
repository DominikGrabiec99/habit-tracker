import { describe, expect, it } from 'vitest'
import { formatScores, validateJournal, valuesFromEntry } from './journalForm'

describe('journal form', () => {
  it('maps entries to values and back', () => {
    expect(valuesFromEntry(null)).toEqual({ mood: null, energy: null, note: '' })
    expect(valuesFromEntry({ date: '2026-12-11', note: 'x', mood: 4, energy: null })).toEqual({ mood: 4, energy: null, note: 'x' })
  })

  it('trims the note and turns an empty one into null', () => {
    expect(validateJournal({ mood: 3, energy: null, note: '  ' })).toEqual({ input: { mood: 3, energy: null, note: null } })
  })

  it('rejects an over-long note', () => {
    expect(validateJournal({ mood: null, energy: null, note: 'x'.repeat(2001) })).toHaveProperty('errors.note')
  })

  it('formats scores', () => {
    expect(formatScores({ mood: 4, energy: 3 })).toBe('Nastrój 4/5 · Energia 3/5')
    expect(formatScores({ mood: null, energy: 2 })).toBe('Energia 2/5')
    expect(formatScores({ mood: null, energy: null })).toBe('')
  })
})
