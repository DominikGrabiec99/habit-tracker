import { describe, expect, it } from 'vitest'
import { emptyProjectFormValues, validateProjectForm } from './projectFormModel'

describe('validateProjectForm', () => {
  it('requires a name', () => {
    const result = validateProjectForm(emptyProjectFormValues())
    expect(result).toEqual({ errors: { name: 'Podaj nazwę projektu.' } })
  })

  it('normalizes empty optional fields to null', () => {
    const result = validateProjectForm({ ...emptyProjectFormValues(), name: '  Remont ' })
    expect(result).toEqual({ input: { name: 'Remont', description: null, dueDate: null, status: 'active' } })
  })

  it('rejects an impossible date', () => {
    const result = validateProjectForm({ ...emptyProjectFormValues(), name: 'x', dueDate: '2027-02-30' })
    expect(result).toEqual({ errors: { dueDate: 'Podaj poprawną datę.' } })
  })
})
