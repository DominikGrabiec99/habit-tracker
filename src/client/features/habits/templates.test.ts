import { describe, expect, it } from 'vitest'
import { validateHabitForm, emptyFormValues } from './habitFormModel'
import { applyNutritionTemplate, NUTRITION_CATEGORY, NUTRITION_TEMPLATES } from './templates'

describe('nutrition templates', () => {
  it('defines the five agreed templates', () => {
    expect(NUTRITION_TEMPLATES.map((t) => [t.name, t.target, t.unit, t.step])).toEqual([
      ['Woda', 2000, 'ml', 250],
      ['Białko', 140, 'g', 20],
      ['Warzywa', 5, 'porcji', 1],
      ['Owoce', 2, 'porcji', 1],
      ['Błonnik', 30, 'g', 5],
    ])
    expect(NUTRITION_TEMPLATES.find((t) => t.id === 'water')?.icon).toBe('glass-water')
    expect(NUTRITION_TEMPLATES.find((t) => t.id === 'vegetables')?.icon).toBe('salad')
    expect(NUTRITION_TEMPLATES.find((t) => t.id === 'fruit')?.icon).toBe('apple')
  })

  it.each(NUTRITION_TEMPLATES)('$name fills a form that passes validation, keeping other fields', (template) => {
    const base = { ...emptyFormValues(), reminderTime: '18:00', scheduleType: 'weekdays' as const }
    const values = applyNutritionTemplate(base, template)
    expect(values).toMatchObject({ type: 'quantity', category: NUTRITION_CATEGORY, reminderTime: '18:00', scheduleType: 'weekdays' })
    const result = validateHabitForm(values)
    expect('input' in result && result.input).toMatchObject({ type: 'quantity', name: template.name, target: template.target, step: template.step })
  })
})
