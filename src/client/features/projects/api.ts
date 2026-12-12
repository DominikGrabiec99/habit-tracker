import { apiFetch } from '@/client/lib/api'
import {
  milestoneResponseSchema,
  projectDetailResponseSchema,
  projectResponseSchema,
  projectsListResponseSchema,
  type MilestoneInputRaw,
  type ProjectInputRaw,
} from '@/shared/schemas/projects'

export const projectsApi = {
  list: () => apiFetch('/api/projects', { schema: projectsListResponseSchema }),
  detail: (id: number) => apiFetch(`/api/projects/${id}`, { schema: projectDetailResponseSchema }),
  create: (body: ProjectInputRaw) => apiFetch('/api/projects', { method: 'POST', body, schema: projectResponseSchema }),
  update: (id: number, body: ProjectInputRaw) => apiFetch(`/api/projects/${id}`, { method: 'PUT', body, schema: projectResponseSchema }),
  remove: (id: number) => apiFetch(`/api/projects/${id}`, { method: 'DELETE' }),
  addMilestone: (projectId: number, body: MilestoneInputRaw) =>
    apiFetch(`/api/projects/${projectId}/milestones`, { method: 'POST', body, schema: milestoneResponseSchema }),
  updateMilestone: (projectId: number, id: number, body: MilestoneInputRaw) =>
    apiFetch(`/api/projects/${projectId}/milestones/${id}`, { method: 'PUT', body, schema: milestoneResponseSchema }),
  setMilestoneDone: (projectId: number, id: number, done: boolean) =>
    apiFetch(`/api/projects/${projectId}/milestones/${id}`, { method: 'PATCH', body: { done }, schema: milestoneResponseSchema }),
  removeMilestone: (projectId: number, id: number) => apiFetch(`/api/projects/${projectId}/milestones/${id}`, { method: 'DELETE' }),
}
