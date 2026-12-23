import { describe, expect, it } from 'vitest'
import { emptyFormValues, validateHabitForm, valuesFromHabit } from './habitFormModel'

describe('validateHabitForm', () => {
  it('requires a name', () => {
    const r = validateHabitForm(emptyFormValues())
    expect('errors' in r && r.errors['name']).toBe('Podaj nazwę nawyku.')
  })

  it('accepts a bool habit', () => {
    const r = validateHabitForm({ ...emptyFormValues(), name: ' Czytanie ' })
    expect('input' in r && r.input.name).toBe('Czytanie')
  })

  it('validates quantity fields with decimal commas', () => {
    const base = { ...emptyFormValues(), name: 'Woda', type: 'quantity' as const }
    const bad = validateHabitForm({ ...base, target: '', unit: '', step: '' })
    expect('errors' in bad && Object.keys(bad.errors).sort()).toEqual(['step', 'target', 'unit'])
    const ok = validateHabitForm({ ...base, target: '2,5', unit: 'l', step: '0,5' })
    expect('input' in ok && ok.input.type === 'quantity' && ok.input.target).toBe(2.5)
    const stepTooBig = validateHabitForm({ ...base, target: '2', unit: 'l', step: '3' })
    expect('errors' in stepTooBig && stepTooBig.errors['step']).toBe('Krok nie może być większy niż cel.')
  })

  it('reports weekday errors under schedule.days', () => {
    const r = validateHabitForm({ ...emptyFormValues(), name: 'x', scheduleType: 'weekdays', days: [] })
    expect('errors' in r && r.errors['schedule.days']).toBe('Wybierz co najmniej jeden dzień.')
  })

  it('sends a null reminder when the switch is off, even if a time is remembered', () => {
    const base = { ...emptyFormValues(), name: 'x', reminderTime: '18:00' }
    const off = validateHabitForm(base)
    expect('input' in off && off.input.reminderTime).toBeNull()
    const on = validateHabitForm({ ...base, reminderEnabled: true })
    expect('input' in on && on.input.reminderTime).toBe('18:00')
    const empty = validateHabitForm({ ...base, reminderEnabled: true, reminderTime: '' })
    expect('errors' in empty && empty.errors['reminderTime']).toBeTruthy()
  })

  it('roundtrips a habit into form values', () => {
    const values = valuesFromHabit({
      id: 1, name: 'Woda', icon: 'droplet', color: 'blue', category: null, type: 'quantity', target: 2.5, unit: 'l', step: 0.5,
      schedule: { type: 'per_week', times: 2 }, reminderTime: '18:00', sort: 1, startDate: '2026-12-11', archivedAt: null,
    })
    expect(values).toMatchObject({ target: '2,5', step: '0,5', scheduleType: 'per_week', times: 2, reminderEnabled: true, reminderTime: '18:00' })
  })
})
