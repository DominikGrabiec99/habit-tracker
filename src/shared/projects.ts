export const PROJECT_NAME_MAX = 100
export const PROJECT_DESCRIPTION_MAX = 1000
export const MILESTONE_TITLE_MAX = 100
/** Limity chronią darmowy plan D1 (listy bez paginacji są ucinane przez LIMIT). */
export const MAX_PROJECTS = 100
export const MAX_MILESTONES = 50
export const PROJECT_TASKS_LIMIT = 200

export const PROJECT_STATUSES = ['active', 'done', 'archived'] as const
export type ProjectStatus = (typeof PROJECT_STATUSES)[number]

export const PROJECT_STATUS_LABELS: Record<ProjectStatus, string> = {
  active: 'Aktywny',
  done: 'Zakończony',
  archived: 'Zarchiwizowany',
}

/** Postęp projektu w % (zrobione zadania / wszystkie); brak zadań = 0. */
export function projectProgress(done: number, total: number): number {
  if (total <= 0) return 0
  return Math.round((Math.min(done, total) / total) * 100)
}
