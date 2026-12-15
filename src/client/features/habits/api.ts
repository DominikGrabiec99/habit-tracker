import { apiFetch } from '@/client/lib/api'
import type { ValuesRange } from '@/shared/habitValues'
import {
  habitDetailResponseSchema,
  habitValuesResponseSchema,
  habitResponseSchema,
  habitsListResponseSchema,
  logResponseSchema,
  type HabitInput,
  type HabitLogInput,
} from '@/shared/schemas/habits'

export const habitsApi = {
  list: () => apiFetch('/api/habits', { schema: habitsListResponseSchema }),
  detail: (id: number) => apiFetch(`/api/habits/${id}`, { schema: habitDetailResponseSchema }),
  values: (id: number, range: ValuesRange) => apiFetch(`/api/habits/${id}/values?range=${range}`, { schema: habitValuesResponseSchema }),
  create: (body: HabitInput) => apiFetch('/api/habits', { method: 'POST', body, schema: habitResponseSchema }),
  update: (id: number, body: HabitInput) => apiFetch(`/api/habits/${id}`, { method: 'PUT', body, schema: habitResponseSchema }),
  remove: (id: number) => apiFetch(`/api/habits/${id}`, { method: 'DELETE' }),
  archive: (id: number) => apiFetch(`/api/habits/${id}/archive`, { method: 'POST', schema: habitResponseSchema }),
  restore: (id: number) => apiFetch(`/api/habits/${id}/restore`, { method: 'POST', schema: habitResponseSchema }),
  reorder: (ids: number[]) => apiFetch('/api/habits/order', { method: 'PUT', body: { ids } }),
  putLog: (id: number, date: string, body: HabitLogInput) =>
    apiFetch(`/api/habits/${id}/logs/${date}`, { method: 'PUT', body, schema: logResponseSchema.optional() }),
  deleteLog: (id: number, date: string) => apiFetch(`/api/habits/${id}/logs/${date}`, { method: 'DELETE' }),
}
