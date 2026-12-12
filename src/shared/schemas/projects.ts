import { z } from 'zod'
import { isValidDay } from '../date'
import {
  MILESTONE_TITLE_MAX,
  PROJECT_DESCRIPTION_MAX,
  PROJECT_NAME_MAX,
  PROJECT_STATUSES,
} from '../projects'
import { tagDtoSchema, taskDtoSchema } from './tasks'

const dueDate = z
  .string()
  .refine(isValidDay, 'Podaj poprawną datę.')
  .nullish()
  .transform((v) => v ?? null)

export const projectStatusSchema = z.enum(PROJECT_STATUSES)

export const projectInputSchema = z.object({
  name: z.string().trim().min(1, 'Podaj nazwę projektu.').max(PROJECT_NAME_MAX, `Nazwa może mieć najwyżej ${PROJECT_NAME_MAX} znaków.`),
  description: z
    .string()
    .trim()
    .max(PROJECT_DESCRIPTION_MAX, `Opis może mieć najwyżej ${PROJECT_DESCRIPTION_MAX} znaków.`)
    .nullish()
    .transform((v) => (v ? v : null)),
  dueDate,
  status: projectStatusSchema.default('active'),
})
export type ProjectInput = z.output<typeof projectInputSchema>
export type ProjectInputRaw = z.input<typeof projectInputSchema>

export const milestoneInputSchema = z.object({
  title: z
    .string()
    .trim()
    .min(1, 'Podaj nazwę kamienia milowego.')
    .max(MILESTONE_TITLE_MAX, `Nazwa może mieć najwyżej ${MILESTONE_TITLE_MAX} znaków.`),
  dueDate,
})
export type MilestoneInput = z.output<typeof milestoneInputSchema>
export type MilestoneInputRaw = z.input<typeof milestoneInputSchema>

export const milestoneDoneSchema = z.object({ done: z.boolean() })

export const projectDtoSchema = z.object({
  id: z.number().int(),
  name: z.string(),
  description: z.string().nullable(),
  dueDate: z.string().nullable(),
  status: projectStatusSchema,
  tasksTotal: z.number().int(),
  tasksDone: z.number().int(),
  milestonesTotal: z.number().int(),
  milestonesDone: z.number().int(),
  /** Zrobione / wszystkie zadania projektu, 0–100. */
  progress: z.number().int(),
})
export type ProjectDto = z.infer<typeof projectDtoSchema>

export const milestoneDtoSchema = z.object({
  id: z.number().int(),
  title: z.string(),
  dueDate: z.string().nullable(),
  done: z.boolean(),
  doneAt: z.string().nullable(),
})
export type MilestoneDto = z.infer<typeof milestoneDtoSchema>

export const projectsListResponseSchema = z.object({ items: z.array(projectDtoSchema) })
export type ProjectsListResponse = z.infer<typeof projectsListResponseSchema>

export const projectDetailResponseSchema = z.object({
  project: projectDtoSchema,
  milestones: z.array(milestoneDtoSchema),
  tasks: z.array(taskDtoSchema),
  tags: z.array(tagDtoSchema),
  truncated: z.boolean(),
})
export type ProjectDetailResponse = z.infer<typeof projectDetailResponseSchema>

export const projectResponseSchema = z.object({ project: projectDtoSchema })
export const milestoneResponseSchema = z.object({ milestone: milestoneDtoSchema })
