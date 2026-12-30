import { z } from 'zod'
import { daySchema, timeSchema } from './common'
import { isValidDay } from '../date'
import {
  MAX_TAGS_PER_TASK,
  SCHEDULE_MANY_LIMIT,
  TAG_COLORS,
  TAG_NAME_MAX,
  TASK_NOTES_MAX,
  TASK_TITLE_MAX,
} from '../tasks'

export const recurrenceSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('daily') }),
  z.object({ type: z.literal('weekly'), day: z.number().int().min(0).max(6) }),
  z.object({
    type: z.literal('weekdays'),
    days: z
      .array(z.number().int().min(0).max(6))
      .min(1, 'Wybierz co najmniej jeden dzień.')
      .max(7)
      .refine((days) => new Set(days).size === days.length, 'Dni nie mogą się powtarzać.'),
  }),
  z.object({ type: z.literal('monthly'), monthDay: z.number().int().min(1).max(31) }),
])
export type RecurrenceInput = z.infer<typeof recurrenceSchema>

const title = z
  .string()
  .trim()
  .min(1, 'Podaj tytuł zadania.')
  .max(TASK_TITLE_MAX, `Tytuł może mieć najwyżej ${TASK_TITLE_MAX} znaków.`)

const day = z.string().refine(isValidDay, 'Podaj poprawną datę.')

export const taskInputSchema = z
  .object({
    title,
    notes: z
      .string()
      .trim()
      .max(TASK_NOTES_MAX, `Notatki mogą mieć najwyżej ${TASK_NOTES_MAX} znaków.`)
      .nullish()
      .transform((v) => (v ? v : null)),
    date: day.nullish().transform((v) => v ?? null),
    startTime: timeSchema
      .nullish()
      .transform((v) => v ?? null),
    durationMin: z
      .number()
      .int('Podaj liczbę minut.')
      .min(5, 'Czas trwania: od 5 do 1440 minut.')
      .max(1440, 'Czas trwania: od 5 do 1440 minut.')
      .nullish()
      .transform((v) => v ?? null),
    priority: z.enum(['normal', 'high']).default('normal'),
    tagIds: z
      .array(z.number().int().positive())
      .max(MAX_TAGS_PER_TASK, `Zadanie może mieć najwyżej ${MAX_TAGS_PER_TASK} tagów.`)
      .refine((ids) => new Set(ids).size === ids.length, 'Tagi nie mogą się powtarzać.')
      .default([]),
    recurrence: recurrenceSchema.nullish().transform((v) => v ?? null),
    /** `undefined` = bez zmiany (PUT), `null` = odepnij od celu. */
    goalId: z.number().int().positive().nullish(),
    /** `undefined` = bez zmiany (PUT), `null` = odepnij od projektu. */
    projectId: z.number().int().positive().nullish(),
  })
  .superRefine((v, ctx) => {
    if (v.startTime && !v.date) {
      ctx.addIssue({ code: 'custom', path: ['startTime'], message: 'Godzina wymaga daty.' })
    }
    if (v.durationMin !== null && !v.startTime) {
      ctx.addIssue({ code: 'custom', path: ['durationMin'], message: 'Czas trwania wymaga godziny.' })
    }
    if (v.recurrence && !v.date) {
      ctx.addIssue({ code: 'custom', path: ['recurrence'], message: 'Zadanie powtarzane musi mieć datę.' })
    }
  })
export type TaskInput = z.output<typeof taskInputSchema>
export type TaskInputRaw = z.input<typeof taskInputSchema>

export const subtaskInputSchema = z.object({ title })
export const taskTitleSchema = z.object({ title })
export const taskStatusSchema = z.object({ status: z.enum(['todo', 'done']) })
export const copyDaySchema = z
  .object({ from: day, to: day })
  .refine((v) => v.from !== v.to, { path: ['to'], message: 'Wybierz inny dzień niż źródłowy.' })
export type CopyDayInput = z.infer<typeof copyDaySchema>
export const copyDayResponseSchema = z.object({
  copied: z.number().int(),
  skipped: z.number().int(),
  planCopied: z.boolean(),
  to: daySchema,
})
export type CopyDayResponse = z.infer<typeof copyDayResponseSchema>

export const moveToTomorrowSchema = z.object({
  scope: z.enum(['overdue', 'today_and_overdue']).default('today_and_overdue'),
})
export type MoveScope = z.infer<typeof moveToTomorrowSchema>['scope']

/** `date: null` = z powrotem na listę bez daty. */
export const scheduleManySchema = z.object({
  ids: z
    .array(z.number().int().positive())
    .min(1, 'Wybierz co najmniej jedno zadanie.')
    .max(SCHEDULE_MANY_LIMIT, `Można wybrać najwyżej ${SCHEDULE_MANY_LIMIT} zadań.`),
  date: day.nullable(),
})
export type ScheduleManyInput = z.infer<typeof scheduleManySchema>

export const tagInputSchema = z.object({
  name: z.string().trim().min(1, 'Podaj nazwę tagu.').max(TAG_NAME_MAX, `Tag może mieć najwyżej ${TAG_NAME_MAX} znaków.`),
  color: z.enum(TAG_COLORS),
})
export type TagInput = z.infer<typeof tagInputSchema>

export const doneQuerySchema = z.object({
  cursor: z.string().max(60).optional(),
  tagId: z.coerce.number().int().positive().optional(),
})


export const tagDtoSchema = z.object({ id: z.number().int(), name: z.string(), color: z.string() })
export type TagDto = z.infer<typeof tagDtoSchema>

export const taskDtoSchema = z.object({
  id: z.number().int(),
  title: z.string(),
  date: daySchema.nullable(),
  startTime: z.string().nullable(),
  durationMin: z.number().int().nullable(),
  priority: z.enum(['normal', 'high']),
  status: z.enum(['todo', 'done']),
  completedAt: z.string().nullable(),
  recurrence: recurrenceSchema.nullable(),
  tagIds: z.array(z.number().int()),
  subtaskCount: z.object({ total: z.number().int(), done: z.number().int() }),
  hasNotes: z.boolean(),
  goalId: z.number().int().nullable().default(null),
  projectId: z.number().int().nullable().default(null),
  sort: z.number().int(),
})
export type TaskDto = z.infer<typeof taskDtoSchema>

const subtaskDtoSchema = z.object({
  id: z.number().int(),
  title: z.string(),
  status: z.enum(['todo', 'done']),
  sort: z.number().int(),
})
export type SubtaskDto = z.infer<typeof subtaskDtoSchema>

const taskDetailDtoSchema = taskDtoSchema.extend({
  notes: z.string().nullable(),
  subtasks: z.array(subtaskDtoSchema),
})
export type TaskDetailDto = z.infer<typeof taskDetailDtoSchema>

export const tasksListResponseSchema = z.object({
  today: daySchema,
  items: z.array(taskDtoSchema),
  tags: z.array(tagDtoSchema),
  truncated: z.boolean(),
})
export type TasksListResponse = z.infer<typeof tasksListResponseSchema>

export const tasksDoneResponseSchema = z.object({
  items: z.array(taskDtoSchema),
  tags: z.array(tagDtoSchema),
  nextCursor: z.string().nullable(),
})
export type TasksDoneResponse = z.infer<typeof tasksDoneResponseSchema>

export const taskResponseSchema = z.object({ task: taskDtoSchema })
export const taskDetailResponseSchema = z.object({ task: taskDetailDtoSchema })
export const taskStatusResponseSchema = z.object({ task: taskDtoSchema, spawned: taskDtoSchema.nullable() })
export const subtaskResponseSchema = z.object({ subtask: subtaskDtoSchema })
export const tagsResponseSchema = z.object({ tags: z.array(tagDtoSchema) })
export const tagResponseSchema = z.object({ tag: tagDtoSchema })
export const moveResponseSchema = z.object({ moved: z.number().int(), date: daySchema })

export const tasksBacklogResponseSchema = z.object({
  items: z.array(taskDtoSchema),
  tags: z.array(tagDtoSchema),
  truncated: z.boolean(),
})
export type TasksBacklogResponse = z.infer<typeof tasksBacklogResponseSchema>

/** `ids` — tylko faktycznie zmienione zadania (na nich działa „Cofnij”). */
export const scheduleManyResponseSchema = z.object({
  updated: z.number().int(),
  ids: z.array(z.number().int()),
  date: daySchema.nullable(),
})
