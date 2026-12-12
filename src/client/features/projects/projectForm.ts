import { projectInputSchema, type ProjectDto, type ProjectInput, type ProjectInputRaw } from '@/shared/schemas/projects'
import type { ProjectStatus } from '@/shared/projects'

export interface ProjectFormValues {
  name: string
  description: string
  dueDate: string
  status: ProjectStatus
}

export type ProjectFormErrors = Partial<Record<string, string>>

export function emptyProjectFormValues(): ProjectFormValues {
  return { name: '', description: '', dueDate: '', status: 'active' }
}

export function valuesFromProject(project: ProjectDto): ProjectFormValues {
  return { name: project.name, description: project.description ?? '', dueDate: project.dueDate ?? '', status: project.status }
}

export function toRawProjectInput(v: ProjectFormValues): ProjectInputRaw {
  return { name: v.name, description: v.description, dueDate: v.dueDate === '' ? null : v.dueDate, status: v.status }
}

/** Waliduje formularz tym samym schematem Zod co serwer. */
export function validateProjectForm(v: ProjectFormValues): { input: ProjectInput } | { errors: ProjectFormErrors } {
  const result = projectInputSchema.safeParse(toRawProjectInput(v))
  if (result.success) return { input: result.data }
  const errors: ProjectFormErrors = {}
  for (const issue of result.error.issues) errors[issue.path.map(String).join('.') || 'form'] ??= issue.message
  return { errors }
}
