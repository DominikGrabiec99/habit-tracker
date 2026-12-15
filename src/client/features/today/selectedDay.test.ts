import { describe, expect, it } from 'vitest'
import { dayTitle, selectableDay, selectableRange } from './selectedDay'

const TODAY = '2026-12-11' // piątek

describe('selectableDay', () => {
  it('accepts days within ±30 of today and rejects the rest', () => {
    expect(selectableDay('2026-12-12', TODAY)).toBe('2026-12-12')
    expect(selectableDay('2026-11-11', TODAY)).toBe('2026-11-11')
    expect(selectableDay('2027-01-10', TODAY)).toBe('2027-01-10')
    expect(selectableDay('2026-11-10', TODAY)).toBeUndefined()
    expect(selectableDay('2027-01-11', TODAY)).toBeUndefined()
  })
  it('treats today, junk and non-strings as no selection', () => {
    expect(selectableDay(TODAY, TODAY)).toBeUndefined()
    expect(selectableDay('2026-02-30', TODAY)).toBeUndefined()
    expect(selectableDay('jutro', TODAY)).toBeUndefined()
    expect(selectableDay(42, TODAY)).toBeUndefined()
  })
})

describe('selectableRange', () => {
  it('is today ± 30 days', () => expect(selectableRange(TODAY)).toEqual({ min: '2026-11-11', max: '2027-01-10' }))
})

describe('dayTitle', () => {
  it('names today, tomorrow, yesterday and other days by weekday', () => {
    expect(dayTitle(TODAY, TODAY)).toBe('Dziś')
    expect(dayTitle('2026-12-12', TODAY)).toBe('Jutro')
    expect(dayTitle('2026-12-10', TODAY)).toBe('Wczoraj')
    expect(dayTitle('2026-12-14', TODAY)).toBe('Poniedziałek')
  })
})
