import { apiFetch } from '@/client/lib/api'
import {
  goalDetailResponseSchema,
  goalOptionsResponseSchema,
  goalResponseSchema,
  goalsResponseSchema,
  type GoalInputRaw,
  type GoalPeriod,
} from '@/shared/schemas/goals'

export const goalsApi = {
  list: (period: GoalPeriod, start: string) =>
    apiFetch(`/api/goals?period=${period}&start=${start}`, { schema: goalsResponseSchema }),
  detail: (id: number) => apiFetch(`/api/goals/${id}`, { schema: goalDetailResponseSchema }),
  options: () => apiFetch('/api/goals/options', { schema: goalOptionsResponseSchema }),
  create: (body: GoalInputRaw) => apiFetch('/api/goals', { method: 'POST', body, schema: goalResponseSchema }),
  update: (id: number, body: GoalInputRaw) => apiFetch(`/api/goals/${id}`, { method: 'PUT', body, schema: goalResponseSchema }),
  setProgress: (id: number, currentValue: number) =>
    apiFetch(`/api/goals/${id}/progress`, { method: 'PATCH', body: { currentValue }, schema: goalResponseSchema }),
  setStatus: (id: number, status: 'todo' | 'done') =>
    apiFetch(`/api/goals/${id}/status`, { method: 'PATCH', body: { status }, schema: goalResponseSchema }),
  remove: (id: number) => apiFetch(`/api/goals/${id}`, { method: 'DELETE' }),
}
