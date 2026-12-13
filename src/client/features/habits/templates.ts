import type { HabitColorKey, HabitIconKey } from '@/shared/habits'
import type { HabitFormValues } from './habitFormModel'

export const NUTRITION_CATEGORY = 'Żywienie'

export interface NutritionTemplate {
  id: string
  name: string
  target: number
  unit: string
  step: number
  icon: HabitIconKey
  color: HabitColorKey
}

/** Szablony „Szybki start: żywienie” — stała po stronie klienta (bez API); po wyborze wszystko można zmienić w formularzu. */
export const NUTRITION_TEMPLATES: readonly NutritionTemplate[] = [
  { id: 'water', name: 'Woda', target: 2000, unit: 'ml', step: 250, icon: 'glass-water', color: 'blue' },
  { id: 'protein', name: 'Białko', target: 140, unit: 'g', step: 20, icon: 'dumbbell', color: 'red' },
  { id: 'vegetables', name: 'Warzywa', target: 5, unit: 'porcji', step: 1, icon: 'salad', color: 'green' },
  { id: 'fruit', name: 'Owoce', target: 2, unit: 'porcji', step: 1, icon: 'apple', color: 'orange' },
  { id: 'fiber', name: 'Błonnik', target: 30, unit: 'g', step: 5, icon: 'leaf', color: 'teal' },
]

/** Wartości formularza po wybraniu szablonu: pola nawyku ilościowego, nazwa, ikona, kolor i kategoria „Żywienie”. */
export function applyNutritionTemplate(values: HabitFormValues, template: NutritionTemplate): HabitFormValues {
  return {
    ...values,
    name: template.name,
    type: 'quantity',
    target: String(template.target),
    unit: template.unit,
    step: String(template.step),
    icon: template.icon,
    color: template.color,
    category: NUTRITION_CATEGORY,
  }
}
