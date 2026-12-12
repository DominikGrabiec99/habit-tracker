import { and, asc, desc, eq, sql } from 'drizzle-orm'
import { MAX_PROJECTS, projectProgress, PROJECT_TASKS_LIMIT } from '@/shared/projects'
import type { MilestoneDto, MilestoneInput, ProjectDto, ProjectInput } from '@/shared/schemas/projects'
import type { Db } from '../client'
import { milestones, projects, tasks, type MilestoneRow } from '../schema'
import { taskListSelect } from './tasks'

/** Pola projektu z licznikami liczonymi w SQL (podzapytania po indeksach `tasks(project_id)` i `milestones(project_id)`). */
function projectFields() {
  return {
    id: projects.id,
    name: projects.name,
    description: projects.description,
    dueDate: projects.dueDate,
    status: projects.status,
    tasksTotal: sql<number>`(SELECT count(*) FROM tasks t WHERE t.project_id = projects.id)`,
    tasksDone: sql<number>`(SELECT count(*) FROM tasks t WHERE t.project_id = projects.id AND t.status = 'done')`,
    milestonesTotal: sql<number>`(SELECT count(*) FROM milestones m WHERE m.project_id = projects.id)`,
    milestonesDone: sql<number>`(SELECT count(*) FROM milestones m WHERE m.project_id = projects.id AND m.done_at IS NOT NULL)`,
  }
}

export interface ProjectQueryRow {
  id: number
  name: string
  description: string | null
  dueDate: string | null
  status: ProjectDto['status']
  tasksTotal: number
  tasksDone: number
  milestonesTotal: number
  milestonesDone: number
}
export function toProjectDto(row: ProjectQueryRow): ProjectDto {
  const tasksTotal = Number(row.tasksTotal)
  const tasksDone = Number(row.tasksDone)
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    dueDate: row.dueDate,
    status: row.status,
    tasksTotal,
    tasksDone,
    milestonesTotal: Number(row.milestonesTotal),
    milestonesDone: Number(row.milestonesDone),
    progress: projectProgress(tasksDone, tasksTotal),
  }
}

const statusOrder = sql`CASE ${projects.status} WHEN 'active' THEN 0 WHEN 'done' THEN 1 ELSE 2 END`

/** Wszystkie projekty (tabela ograniczona do `MAX_PROJECTS` wierszy): aktywne, zakończone, zarchiwizowane. */
export function projectsListQuery(db: Db) {
  return db
    .select(projectFields())
    .from(projects)
    .orderBy(statusOrder, sql`${projects.dueDate} IS NULL`, asc(projects.dueDate), desc(projects.id))
    .limit(MAX_PROJECTS)
}

export function projectByIdQuery(db: Db, id: number) {
  return db.select(projectFields()).from(projects).where(eq(projects.id, id)).limit(1)
}

export async function findProject(db: Db, id: number): Promise<{ id: number } | undefined> {
  const rows = await db.select({ id: projects.id }).from(projects).where(eq(projects.id, id)).limit(1)
  return rows[0]
}

export function projectCountQuery(db: Db) {
  return db.select({ count: sql<number>`count(*)` }).from(projects)
}

export function insertProjectQuery(db: Db, input: ProjectInput, now: string) {
  return db
    .insert(projects)
    .values({ name: input.name, description: input.description, dueDate: input.dueDate, status: input.status, createdAt: now, updatedAt: now })
    .returning({ id: projects.id })
}

export function updateProjectQuery(db: Db, id: number, input: ProjectInput, now: string) {
  return db
    .update(projects)
    .set({ name: input.name, description: input.description, dueDate: input.dueDate, status: input.status, updatedAt: now })
    .where(eq(projects.id, id))
    .returning({ id: projects.id })
}

/** Usuwa projekt; kamienie milowe znikają kaskadowo, zadania zostają (`project_id` → NULL). */
export function deleteProjectQuery(db: Db, id: number) {
  return db.delete(projects).where(eq(projects.id, id)).returning({ id: projects.id })
}

/** Zadania główne projektu (indeks `tasks(project_id)`): otwarte przed zrobionymi; `LIMIT + 1` wykrywa obcięcie. */
export function projectTasksQuery(db: Db, projectId: number) {
  return taskListSelect(db)
    .where(and(eq(tasks.projectId, projectId)))
    .orderBy(
      sql`${tasks.status} = 'done'`,
      sql`${tasks.date} IS NULL`,
      asc(tasks.date),
      sql`${tasks.startTime} IS NULL`,
      asc(tasks.startTime),
      asc(tasks.sort),
      asc(tasks.id),
    )
    .limit(PROJECT_TASKS_LIMIT + 1)
}

// --- Kamienie milowe -----------------------------------------------------------------------

export function toMilestoneDto(row: Pick<MilestoneRow, 'id' | 'title' | 'dueDate' | 'doneAt'>): MilestoneDto {
  return { id: row.id, title: row.title, dueDate: row.dueDate, done: row.doneAt !== null, doneAt: row.doneAt }
}

const milestoneFields = {
  id: milestones.id,
  title: milestones.title,
  dueDate: milestones.dueDate,
  doneAt: milestones.doneAt,
}

/** Niezrobione najpierw, wg terminu (bez terminu na końcu). */
export function milestonesQuery(db: Db, projectId: number) {
  return db
    .select(milestoneFields)
    .from(milestones)
    .where(eq(milestones.projectId, projectId))
    .orderBy(sql`${milestones.doneAt} IS NOT NULL`, sql`${milestones.dueDate} IS NULL`, asc(milestones.dueDate), asc(milestones.id))
    .limit(100)
}

export function milestoneByIdQuery(db: Db, projectId: number, id: number) {
  return db
    .select(milestoneFields)
    .from(milestones)
    .where(and(eq(milestones.projectId, projectId), eq(milestones.id, id)))
    .limit(1)
}

export function milestoneCountQuery(db: Db, projectId: number) {
  return db.select({ count: sql<number>`count(*)` }).from(milestones).where(eq(milestones.projectId, projectId))
}

export function insertMilestoneQuery(db: Db, projectId: number, input: MilestoneInput, now: string) {
  return db
    .insert(milestones)
    .values({ projectId, title: input.title, dueDate: input.dueDate, createdAt: now })
    .returning(milestoneFields)
}

export function updateMilestoneQuery(db: Db, projectId: number, id: number, input: MilestoneInput) {
  return db
    .update(milestones)
    .set({ title: input.title, dueDate: input.dueDate })
    .where(and(eq(milestones.projectId, projectId), eq(milestones.id, id)))
    .returning(milestoneFields)
}

export function setMilestoneDoneQuery(db: Db, projectId: number, id: number, doneAt: string | null) {
  return db
    .update(milestones)
    .set({ doneAt })
    .where(and(eq(milestones.projectId, projectId), eq(milestones.id, id)))
    .returning(milestoneFields)
}

export function deleteMilestoneQuery(db: Db, projectId: number, id: number) {
  return db
    .delete(milestones)
    .where(and(eq(milestones.projectId, projectId), eq(milestones.id, id)))
    .returning({ id: milestones.id })
}
