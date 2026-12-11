import { describe, expect, it } from 'vitest'
import { habitInputSchema, habitLogInputSchema, reorderSchema } from './habits'

const bool = { type: 'bool', name: '  Czytanie ', icon: 'book-open', color: 'green', schedule: { type: 'daily' } }
const qty = {
  type: 'quantity',
  name: 'Woda',
  icon: 'droplet',
  color: 'blue',
  schedule: { type: 'daily' },
  target: 2000,
  unit: 'ml',
  step: 250,
}

describe('habitInputSchema', () => {
  it('accepts a bool habit and normalizes fields', () => {
    const r = habitInputSchema.parse({ ...bool, category: '  ', reminderTime: '18:00' })
    expect(r.name).toBe('Czytanie')
    expect(r.category).toBeNull()
    expect(r.reminderTime).toBe('18:00')
  })

  it('accepts quantity with decimal comma strings', () => {
    const r = habitInputSchema.parse({ ...qty, target: '2,5', step: '0,5', unit: 'l' })
    expect(r.type === 'quantity' && r.target).toBe(2.5)
    expect(r.type === 'quantity' && r.step).toBe(0.5)
  })

  it('rejects empty name with Polish message', () => {
    const r = habitInputSchema.safeParse({ ...bool, name: ' ' })
    expect(r.success).toBe(false)
    expect(r.error?.issues[0]?.message).toBe('Podaj nazwę nawyku.')
  })

  it('rejects step > target on field step', () => {
    const r = habitInputSchema.safeParse({ ...qty, step: 3000 })
    expect(r.success).toBe(false)
    expect(r.error?.issues[0]?.path).toEqual(['step'])
  })

  it('rejects non-numeric / non-positive target', () => {
    expect(habitInputSchema.safeParse({ ...qty, target: 'abc' }).success).toBe(false)
    expect(habitInputSchema.safeParse({ ...qty, target: 0 }).success).toBe(false)
  })

  it('validates schedules', () => {
    expect(habitInputSchema.safeParse({ ...bool, schedule: { type: 'weekdays', days: [] } }).success).toBe(false)
    expect(habitInputSchema.safeParse({ ...bool, schedule: { type: 'weekdays', days: [1, 1] } }).success).toBe(false)
    expect(habitInputSchema.safeParse({ ...bool, schedule: { type: 'weekdays', days: [7] } }).success).toBe(false)
    expect(habitInputSchema.safeParse({ ...bool, schedule: { type: 'weekdays', days: [0, 4] } }).success).toBe(true)
    expect(habitInputSchema.safeParse({ ...bool, schedule: { type: 'per_week', times: 7 } }).success).toBe(false)
    expect(habitInputSchema.safeParse({ ...bool, schedule: { type: 'per_week', times: 3 } }).success).toBe(true)
  })

  it('rejects bad time, unknown icon and too long category', () => {
    expect(habitInputSchema.safeParse({ ...bool, reminderTime: '25:00' }).success).toBe(false)
    expect(habitInputSchema.safeParse({ ...bool, icon: 'bike' }).success).toBe(false)
    expect(habitInputSchema.safeParse({ ...bool, category: 'x'.repeat(31) }).success).toBe(false)
  })
})

describe('habitLogInputSchema / reorderSchema', () => {
  it('accepts status or value only', () => {
    expect(habitLogInputSchema.safeParse({ status: 'done' }).success).toBe(true)
    expect(habitLogInputSchema.safeParse({ value: 2.5 }).success).toBe(true)
    expect(habitLogInputSchema.safeParse({ status: 'partial' }).success).toBe(false)
    expect(habitLogInputSchema.safeParse({ value: -1 }).success).toBe(false)
    expect(habitLogInputSchema.safeParse({}).success).toBe(false)
  })

  it('reorder requires unique ids', () => {
    expect(reorderSchema.safeParse({ ids: [1, 2, 3] }).success).toBe(true)
    expect(reorderSchema.safeParse({ ids: [1, 1] }).success).toBe(false)
    expect(reorderSchema.safeParse({ ids: [] }).success).toBe(false)
  })
})
