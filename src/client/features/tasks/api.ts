import { apiFetch } from '@/client/lib/api'
import type { ScheduleInput } from '@/shared/schemas/calendar'
import {
  copyDayResponseSchema,
  moveResponseSchema,
  scheduleManyResponseSchema,
  tasksBacklogResponseSchema,
  subtaskResponseSchema,
  tagResponseSchema,
  tagsResponseSchema,
  taskDetailResponseSchema,
  taskResponseSchema,
  tasksDoneResponseSchema,
  tasksListResponseSchema,
  taskStatusResponseSchema,
  type CopyDayInput,
  type MoveScope,
  type ScheduleManyInput,
  type TagInput,
  type TaskInputRaw,
} from '@/shared/schemas/tasks'

export const tasksApi = {
  list: () => apiFetch('/api/tasks', { schema: tasksListResponseSchema }),
  done: (params: { cursor?: string | null; tagId?: number | null }) => {
    const query = new URLSearchParams()
    if (params.cursor) query.set('cursor', params.cursor)
    if (params.tagId) query.set('tagId', String(params.tagId))
    const suffix = query.size > 0 ? `?${query.toString()}` : ''
    return apiFetch(`/api/tasks/done${suffix}`, { schema: tasksDoneResponseSchema })
  },
  backlog: () => apiFetch('/api/tasks/backlog', { schema: tasksBacklogResponseSchema }),
  scheduleMany: (body: ScheduleManyInput) =>
    apiFetch('/api/tasks/schedule-many', { method: 'POST', body, schema: scheduleManyResponseSchema }),
  detail: (id: number) => apiFetch(`/api/tasks/${id}`, { schema: taskDetailResponseSchema }),
  create: (body: TaskInputRaw) => apiFetch('/api/tasks', { method: 'POST', body, schema: taskResponseSchema }),
  update: (id: number, body: TaskInputRaw) => apiFetch(`/api/tasks/${id}`, { method: 'PUT', body, schema: taskResponseSchema }),
  rename: (id: number, title: string) => apiFetch(`/api/tasks/${id}`, { method: 'PATCH', body: { title }, schema: taskResponseSchema }),
  setStatus: (id: number, status: 'todo' | 'done') =>
    apiFetch(`/api/tasks/${id}/status`, { method: 'PATCH', body: { status }, schema: taskStatusResponseSchema }),
  schedule: (id: number, body: ScheduleInput) =>
    apiFetch(`/api/tasks/${id}/schedule`, { method: 'PATCH', body, schema: taskResponseSchema }),
  addSubtask: (id: number, title: string) =>
    apiFetch(`/api/tasks/${id}/subtasks`, { method: 'POST', body: { title }, schema: subtaskResponseSchema }),
  remove: (id: number) => apiFetch(`/api/tasks/${id}`, { method: 'DELETE' }),
  moveToTomorrow: (id: number) => apiFetch(`/api/tasks/${id}/move-to-tomorrow`, { method: 'POST', schema: taskResponseSchema }),
  copyDay: (body: CopyDayInput) => apiFetch('/api/tasks/copy-day', { method: 'POST', body, schema: copyDayResponseSchema }),
  moveManyToTomorrow: (scope: MoveScope) =>
    apiFetch('/api/tasks/move-to-tomorrow', { method: 'POST', body: { scope }, schema: moveResponseSchema }),
}

export const tagsApi = {
  list: () => apiFetch('/api/tags', { schema: tagsResponseSchema }),
  create: (body: TagInput) => apiFetch('/api/tags', { method: 'POST', body, schema: tagResponseSchema }),
}
