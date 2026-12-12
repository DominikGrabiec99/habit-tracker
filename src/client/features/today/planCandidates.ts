import { PLAN_SIZE } from '@/shared/goals'
import type { PlanItemInput } from '@/shared/schemas/plan'
import type { TodayResponse } from '@/shared/schemas/today'

export interface PlanCandidate {
  key: string
  kind: 'task' | 'goal'
  id: number
  title: string
}

export const candidateKey = (kind: 'task' | 'goal', id: number) => `${kind === 'task' ? 't' : 'g'}${id}`

/**
 * Do wyboru w Top 3: otwarte zadania na dziś i zaległe oraz proste (bez celu liczbowego) cele dnia;
 * pozycje już wybrane zostają na liście, nawet gdy są zrobione.
 */
export function planCandidates(today: Pick<TodayResponse, 'tasks' | 'goals' | 'plan'>): { tasks: PlanCandidate[]; goals: PlanCandidate[] } {
  const chosen = new Set(today.plan.items.map((i) => candidateKey(i.kind, i.id)))
  const tasks = [...today.tasks.items, ...today.tasks.overdue]
    .filter((t) => t.status === 'todo' || chosen.has(candidateKey('task', t.id)))
    .map((t): PlanCandidate => ({ key: candidateKey('task', t.id), kind: 'task', id: t.id, title: t.title }))
  const goals = today.goals.items
    .filter((g) => (!g.measurable && g.status === 'todo') || chosen.has(candidateKey('goal', g.id)))
    .map((g): PlanCandidate => ({ key: candidateKey('goal', g.id), kind: 'goal', id: g.id, title: g.title }))
  return { tasks, goals }
}

/** Wybrane klucze (w kolejności wyboru) → wejście API; nieznane klucze są pomijane, wynik ≤ 3. */
export function toPlanInput(selected: string[]): { items: PlanItemInput[] } {
  const items = selected.flatMap((key): PlanItemInput[] => {
    const id = Number(key.slice(1))
    if (!Number.isSafeInteger(id)) return []
    return key.startsWith('t') ? [{ taskId: id }] : key.startsWith('g') ? [{ goalId: id }] : []
  })
  return { items: items.slice(0, PLAN_SIZE) }
}
