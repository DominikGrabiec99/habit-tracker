import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { call, createGoal, createHabit, createTask, getGoal, resetDb, seedLog, setupAccount, type CreatedGoal } from '../setup/helpers'

let cookie: string

beforeEach(async () => {
  await resetDb()
  cookie = await setupAccount()
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-12-11T10:00:00Z')) // piątek, tydzień 50 (7–13 grudnia)
})
afterEach(() => vi.useRealTimers())

interface ListBody {
  period: string
  start: string
  end: string
  items: CreatedGoal[]
  parents: CreatedGoal[]
}

async function list(query: string): Promise<ListBody> {
  const res = await call(`/api/goals${query}`, { cookie })
  expect(res.status).toBe(200)
  return (await res.json()) as ListBody
}

describe('auth', () => {
  it('requires a session on every goals endpoint (401)', async () => {
    const goal = await createGoal(cookie)
    const calls: [string, string, unknown?][] = [
      ['GET', '/api/goals'],
      ['GET', '/api/goals/options'],
      ['POST', '/api/goals', { title: 'x', period: 'day', periodStart: '2026-12-11' }],
      ['GET', `/api/goals/${goal.id}`],
      ['PUT', `/api/goals/${goal.id}`, { title: 'x', period: 'week', periodStart: '2026-12-07' }],
      ['PATCH', `/api/goals/${goal.id}/progress`, { currentValue: 1 }],
      ['PATCH', `/api/goals/${goal.id}/status`, { status: 'done' }],
      ['DELETE', `/api/goals/${goal.id}`],
    ]
    for (const [method, path, body] of calls) {
      const res = await call(path, { method, body })
      expect(res.status, `${method} ${path}`).toBe(401)
    }
  })
})

describe('GET /api/goals', () => {
  it('defaults to the current Warsaw week and returns goals of that period only, with parents', async () => {
    const month = await createGoal(cookie, { title: 'Grudzień', period: 'month', periodStart: '2026-12-01' })
    const week = await createGoal(cookie, { title: 'Tydzień 50', parentId: month.id })
    await createGoal(cookie, { title: 'Inny tydzień', periodStart: '2026-12-14' })
    const body = await list('')
    expect(body).toMatchObject({ period: 'week', start: '2026-12-07', end: '2026-12-13' })
    expect(body.items.map((g) => g.id)).toEqual([week.id])
    expect(body.items[0]?.parentTitle).toBe('Grudzień')
    expect(body.parents.map((g) => g.id)).toEqual([month.id])
  })

  it('normalizes start to the period start (any day of the week/month works)', async () => {
    await createGoal(cookie, { title: 'M', period: 'month', periodStart: '2026-12-01' })
    expect((await list('?period=month&start=2026-12-24')).start).toBe('2026-12-01')
    expect((await list('?period=week&start=2026-12-13')).start).toBe('2026-12-07')
    expect((await list('?period=day&start=2026-12-13')).start).toBe('2026-12-13')
  })

  it('uses the Warsaw day: 23:30 UTC on Sunday 13 Dec is already Monday 14 Dec (next week)', async () => {
    vi.setSystemTime(new Date('2026-12-13T23:30:00Z'))
    expect((await list('')).start).toBe('2026-12-14')
    expect((await list('?period=day')).start).toBe('2026-12-14')
  })

  it('a week belongs to the month of its Monday (30 Nov – 6 Dec is a November week)', async () => {
    const nov = await createGoal(cookie, { title: 'Listopad', period: 'month', periodStart: '2026-11-01' })
    const week = await createGoal(cookie, { title: 'Przełom', periodStart: '2026-11-30', parentId: nov.id })
    expect(week.parentId).toBe(nov.id)
    expect((await list('?period=week&start=2026-12-03')).parents.map((g) => g.id)).toEqual([nov.id])
  })

  it('rejects an invalid period or start (400)', async () => {
    expect((await call('/api/goals?period=year', { cookie })).status).toBe(400)
    expect((await call('/api/goals?start=2026-02-30', { cookie })).status).toBe(400)
  })
})

describe('POST /api/goals validation', () => {
  const post = (body: Record<string, unknown>) => call('/api/goals', { cookie, body })
  const field = async (res: Response) => ((await res.json()) as { error: { field?: string } }).error.field

  it('creates a goal (201) and trims the title', async () => {
    const res = await post({ title: '  Czytać  ', period: 'day', periodStart: '2026-12-11', targetValue: 3, unit: 'rozdz.' })
    expect(res.status).toBe(201)
    const { goal } = (await res.json()) as { goal: CreatedGoal }
    expect(goal).toMatchObject({ title: 'Czytać', targetValue: 3, unit: 'rozdz.', progress: 0, measurable: true, periodEnd: '2026-12-11' })
  })

  it('rejects empty title, bad period starts and habit without habitId/target', async () => {
    expect(await field(await post({ title: ' ', period: 'day', periodStart: '2026-12-11' }))).toBe('title')
    expect(await field(await post({ title: 'x', period: 'week', periodStart: '2026-12-08' }))).toBe('periodStart')
    expect(await field(await post({ title: 'x', period: 'month', periodStart: '2026-12-02' }))).toBe('periodStart')
    expect(await field(await post({ title: 'x', period: 'day', periodStart: '2026-02-30' }))).toBe('periodStart')
    expect(await field(await post({ title: 'x', period: 'day', periodStart: '2026-12-11', targetValue: 0 }))).toBe('targetValue')
    expect(await field(await post({ title: 'x', period: 'day', periodStart: '2026-12-11', source: 'habit', targetValue: 3 }))).toBe('habitId')
    const habit = await createHabit(cookie)
    expect(await field(await post({ title: 'x', period: 'day', periodStart: '2026-12-11', source: 'habit', habitId: habit.id }))).toBe('targetValue')
  })

  it('rejects an unknown habit and an archived one', async () => {
    const base = { title: 'x', period: 'week', periodStart: '2026-12-07', source: 'habit', targetValue: 3 }
    expect(await field(await post({ ...base, habitId: 999 }))).toBe('habitId')
    const habit = await createHabit(cookie)
    await call(`/api/habits/${habit.id}/archive`, { cookie, method: 'POST' })
    expect(await field(await post({ ...base, habitId: habit.id }))).toBe('habitId')
  })

  it('enforces parent rules: one level up, containing the child period, no parent for months', async () => {
    const month = await createGoal(cookie, { period: 'month', periodStart: '2026-12-01' })
    const nextMonth = await createGoal(cookie, { period: 'month', periodStart: '2027-01-01' })
    const week = await createGoal(cookie, { parentId: month.id })
    expect(await field(await post({ title: 'x', period: 'week', periodStart: '2026-12-14', parentId: nextMonth.id }))).toBe('parentId')
    expect(await field(await post({ title: 'x', period: 'day', periodStart: '2026-12-11', parentId: month.id }))).toBe('parentId')
    expect(await field(await post({ title: 'x', period: 'day', periodStart: '2026-12-14', parentId: week.id }))).toBe('parentId')
    expect(await field(await post({ title: 'x', period: 'month', periodStart: '2026-12-01', parentId: month.id }))).toBe('parentId')
    expect(await field(await post({ title: 'x', period: 'day', periodStart: '2026-12-11', parentId: 999 }))).toBe('parentId')
    expect((await post({ title: 'x', period: 'day', periodStart: '2026-12-11', parentId: week.id })).status).toBe(201)
  })
})

describe('parentId cannot form a cycle', () => {
  // Cykl jest niemożliwy z konstrukcji: rodzic musi być z okresu o jeden poziom wyżej (day → week → month,
  // miesiąc bez rodzica), a okres celu nie może się zmienić — nie ma osobnego sprawdzania cykli w kodzie.
  const put = (id: number, body: Record<string, unknown>) =>
    call(`/api/goals/${id}`, { cookie, method: 'PUT', body: { title: 'x', ...body } })
  const fieldOf = async (res: Response) => ((await res.json()) as { error: { field?: string } }).error.field

  it('rejects a goal as its own parent and a descendant or same-level goal as parent (PUT)', async () => {
    const month = await createGoal(cookie, { period: 'month', periodStart: '2026-12-01' })
    const week = await createGoal(cookie, { parentId: month.id })
    const day = await createGoal(cookie, { period: 'day', periodStart: '2026-12-11', parentId: week.id })

    const self = await put(week.id, { period: 'week', periodStart: '2026-12-07', parentId: week.id })
    expect(self.status).toBe(400)
    expect(await fieldOf(self)).toBe('parentId')
    // miesiąc nie może mieć rodzica (także własnego potomka)
    expect(await fieldOf(await put(month.id, { period: 'month', periodStart: '2026-12-01', parentId: week.id }))).toBe('parentId')
    // tydzień nie może mieć za rodzica dnia (własnego potomka)
    expect(await fieldOf(await put(week.id, { period: 'week', periodStart: '2026-12-07', parentId: day.id }))).toBe('parentId')
    // zmiana okresu (czyli przepięcie w hierarchii) jest zabroniona
    expect((await put(week.id, { period: 'day', periodStart: '2026-12-07', parentId: month.id })).status).toBe(400)

    expect((await getGoal(cookie, week.id)).parentId).toBe(month.id)
    expect((await getGoal(cookie, month.id)).parentId).toBeNull()
  })
})

describe('PUT / PATCH / DELETE', () => {
  it('updates fields but refuses to change the period (400), 404 when missing', async () => {
    const goal = await createGoal(cookie, { title: 'Stary' })
    const ok = await call(`/api/goals/${goal.id}`, { cookie, method: 'PUT', body: { title: 'Nowy', period: 'week', periodStart: '2026-12-07', targetValue: 5, unit: 'h' } })
    expect(ok.status).toBe(200)
    expect(((await ok.json()) as { goal: CreatedGoal }).goal).toMatchObject({ title: 'Nowy', targetValue: 5, unit: 'h' })
    const moved = await call(`/api/goals/${goal.id}`, { cookie, method: 'PUT', body: { title: 'Nowy', period: 'week', periodStart: '2026-12-14' } })
    expect(moved.status).toBe(400)
    const missing = await call('/api/goals/999', { cookie, method: 'PUT', body: { title: 'x', period: 'week', periodStart: '2026-12-07' } })
    expect(missing.status).toBe(404)
  })

  it('PATCH progress changes only manual goals; habit goals reject it (400); validates the value', async () => {
    const goal = await createGoal(cookie, { targetValue: 10 })
    const res = await call(`/api/goals/${goal.id}/progress`, { cookie, method: 'PATCH', body: { currentValue: 4 } })
    expect(((await res.json()) as { goal: CreatedGoal }).goal).toMatchObject({ value: 4, progress: 40, done: false })
    expect((await call(`/api/goals/${goal.id}/progress`, { cookie, method: 'PATCH', body: { currentValue: -1 } })).status).toBe(400)
    expect((await call(`/api/goals/${goal.id}/progress`, { cookie, method: 'PATCH', body: { currentValue: 'x' } })).status).toBe(400)
    const habit = await createHabit(cookie)
    const auto = await createGoal(cookie, { source: 'habit', habitId: habit.id, targetValue: 3 })
    expect((await call(`/api/goals/${auto.id}/progress`, { cookie, method: 'PATCH', body: { currentValue: 1 } })).status).toBe(400)
    expect((await call('/api/goals/999/progress', { cookie, method: 'PATCH', body: { currentValue: 1 } })).status).toBe(404)
  })

  it('PATCH status marks a plain goal done (100%) and back', async () => {
    const goal = await createGoal(cookie)
    const done = await call(`/api/goals/${goal.id}/status`, { cookie, method: 'PATCH', body: { status: 'done' } })
    expect(((await done.json()) as { goal: CreatedGoal }).goal).toMatchObject({ status: 'done', progress: 100, done: true })
    const back = await call(`/api/goals/${goal.id}/status`, { cookie, method: 'PATCH', body: { status: 'todo' } })
    expect(((await back.json()) as { goal: CreatedGoal }).goal).toMatchObject({ status: 'todo', progress: 0, done: false })
    expect((await call('/api/goals/999/status', { cookie, method: 'PATCH', body: { status: 'done' } })).status).toBe(404)
    expect((await call(`/api/goals/${goal.id}/status`, { cookie, method: 'PATCH', body: { status: 'x' } })).status).toBe(400)
  })

  it('DELETE removes the goal, detaches children and tasks (204), 404 when missing', async () => {
    const week = await createGoal(cookie)
    const day = await createGoal(cookie, { period: 'day', periodStart: '2026-12-11', parentId: week.id })
    const task = await createTask(cookie, { goalId: week.id })
    expect((await call(`/api/goals/${week.id}`, { cookie, method: 'DELETE' })).status).toBe(204)
    expect((await getGoal(cookie, day.id)).parentId).toBeNull()
    const t = (await (await call(`/api/tasks/${task.id}`, { cookie })).json()) as { task: { goalId: number | null } }
    expect(t.task.goalId).toBeNull()
    expect((await call(`/api/goals/${week.id}`, { cookie, method: 'DELETE' })).status).toBe(404)
  })

  it('GET /:id returns the goal with its linked tasks; GET /options lists open goals', async () => {
    const goal = await createGoal(cookie, { source: 'tasks' })
    const done = await createGoal(cookie, { title: 'Zrobiony' })
    await call(`/api/goals/${done.id}/status`, { cookie, method: 'PATCH', body: { status: 'done' } })
    await createTask(cookie, { title: 'Z celu', goalId: goal.id })
    const res = await call(`/api/goals/${goal.id}`, { cookie })
    const body = (await res.json()) as { goal: CreatedGoal; tasks: { title: string }[] }
    expect(body.tasks.map((t) => t.title)).toEqual(['Z celu'])
    const options = (await (await call('/api/goals/options', { cookie })).json()) as { items: { id: number }[] }
    expect(options.items.map((g) => g.id)).toEqual([goal.id])
    expect((await call('/api/goals/999', { cookie })).status).toBe(404)
  })
})

describe('progress from a habit', () => {
  it('counts only done logs inside the week (Mon–Sun boundaries)', async () => {
    const habit = await createHabit(cookie)
    const goal = await createGoal(cookie, { source: 'habit', habitId: habit.id, targetValue: 5, unit: 'razy' })
    await seedLog(habit.id, '2026-12-06', 'done') // niedziela przed
    await seedLog(habit.id, '2026-12-07', 'done')
    await seedLog(habit.id, '2026-12-09', 'done')
    await seedLog(habit.id, '2026-12-10', 'partial')
    await seedLog(habit.id, '2026-12-13', 'done') // niedziela, ostatni dzień
    await seedLog(habit.id, '2026-12-14', 'done') // poniedziałek po
    expect(await getGoal(cookie, goal.id)).toMatchObject({ value: 3, progress: 60, habitName: 'Czytanie', done: false })
    await seedLog(habit.id, '2026-12-08', 'done')
    await seedLog(habit.id, '2026-12-11', 'done')
    expect(await getGoal(cookie, goal.id)).toMatchObject({ value: 5, progress: 100, done: true })
    await seedLog(habit.id, '2026-12-12', 'done')
    expect((await getGoal(cookie, goal.id)).progress).toBe(100) // ponad cel — maksymalnie 100%
  })

  it('counts a whole month including its first and last day (31 Dec) and a day goal only that day', async () => {
    const habit = await createHabit(cookie)
    const month = await createGoal(cookie, { period: 'month', periodStart: '2026-12-01', source: 'habit', habitId: habit.id, targetValue: 4 })
    const day = await createGoal(cookie, { period: 'day', periodStart: '2026-12-11', source: 'habit', habitId: habit.id, targetValue: 1 })
    for (const d of ['2026-11-30', '2026-12-01', '2026-12-11', '2026-12-31', '2027-01-01']) await seedLog(habit.id, d, 'done')
    expect(await getGoal(cookie, month.id)).toMatchObject({ value: 3, progress: 75 })
    expect(await getGoal(cookie, day.id)).toMatchObject({ value: 1, progress: 100, done: true })
  })

  it('handles February in a leap and a non-leap year', async () => {
    const habit = await createHabit(cookie)
    const feb = await createGoal(cookie, { period: 'month', periodStart: '2028-02-01', source: 'habit', habitId: habit.id, targetValue: 2 })
    for (const d of ['2028-02-29', '2028-03-01']) await seedLog(habit.id, d, 'done')
    expect((await getGoal(cookie, feb.id)).value).toBe(1)
    const feb27 = await createGoal(cookie, { period: 'month', periodStart: '2027-02-01', source: 'habit', habitId: habit.id, targetValue: 2 })
    for (const d of ['2027-02-28', '2027-03-01']) await seedLog(habit.id, d, 'done')
    expect((await getGoal(cookie, feb27.id)).value).toBe(1)
  })
})

describe('progress from tasks', () => {
  it('without a target: done / linked tasks; with a target: done / target; empty = 0%', async () => {
    const goal = await createGoal(cookie, { source: 'tasks' })
    expect(await getGoal(cookie, goal.id)).toMatchObject({ progress: 0, taskCount: { total: 0, done: 0 }, measurable: true })
    const a = await createTask(cookie, { title: 'A', goalId: goal.id })
    await createTask(cookie, { title: 'B', goalId: goal.id })
    await createTask(cookie, { title: 'C', goalId: goal.id })
    await createTask(cookie, { title: 'Obce' })
    await call(`/api/tasks/${a.id}/status`, { cookie, method: 'PATCH', body: { status: 'done' } })
    expect(await getGoal(cookie, goal.id)).toMatchObject({ progress: 33, value: 1, taskCount: { total: 3, done: 1 } })
    await call(`/api/goals/${goal.id}`, { cookie, method: 'PUT', body: { title: 'Cel', period: 'week', periodStart: '2026-12-07', source: 'tasks', targetValue: 4 } })
    expect(await getGoal(cookie, goal.id)).toMatchObject({ progress: 25 })
  })

  it('a task can be moved between goals and unlinked; unknown goal is rejected (400)', async () => {
    const one = await createGoal(cookie, { source: 'tasks' })
    const two = await createGoal(cookie, { source: 'tasks', title: 'Drugi' })
    const task = await createTask(cookie, { goalId: one.id })
    const put = (goalId: number | null | undefined) =>
      call(`/api/tasks/${task.id}`, { cookie, method: 'PUT', body: { title: 'Zadanie', ...(goalId === undefined ? {} : { goalId }) } })
    expect((await put(two.id)).status).toBe(200)
    expect((await getGoal(cookie, two.id)).taskCount.total).toBe(1)
    expect((await put(undefined)).status).toBe(200) // bez zmiany
    expect((await getGoal(cookie, two.id)).taskCount.total).toBe(1)
    expect((await put(null)).status).toBe(200)
    expect((await getGoal(cookie, two.id)).taskCount.total).toBe(0)
    expect((await put(999)).status).toBe(400)
    expect((await call('/api/tasks', { cookie, body: { title: 'x', goalId: 999 } })).status).toBe(400)
  })
})

describe('progress of parent goals', () => {
  it('a goal without its own source averages its children; done status overrides', async () => {
    const month = await createGoal(cookie, { title: 'Miesiąc', period: 'month', periodStart: '2026-12-01' })
    expect(await getGoal(cookie, month.id)).toMatchObject({ progress: 0, childCount: 0, measurable: false })
    const w1 = await createGoal(cookie, { title: 'W1', parentId: month.id, targetValue: 10 })
    const w2 = await createGoal(cookie, { title: 'W2', periodStart: '2026-12-14', parentId: month.id })
    await call(`/api/goals/${w1.id}/progress`, { cookie, method: 'PATCH', body: { currentValue: 5 } })
    expect((await getGoal(cookie, month.id)).progress).toBe(25) // (50 + 0) / 2
    await call(`/api/goals/${w2.id}/status`, { cookie, method: 'PATCH', body: { status: 'done' } })
    expect(await getGoal(cookie, month.id)).toMatchObject({ progress: 75, childCount: 2, done: false })
    await call(`/api/goals/${month.id}/status`, { cookie, method: 'PATCH', body: { status: 'done' } })
    expect((await getGoal(cookie, month.id)).progress).toBe(100)
  })

  it('goes three levels deep: month <- week <- day', async () => {
    const month = await createGoal(cookie, { period: 'month', periodStart: '2026-12-01' })
    const week = await createGoal(cookie, { parentId: month.id })
    const d1 = await createGoal(cookie, { period: 'day', periodStart: '2026-12-08', parentId: week.id })
    await createGoal(cookie, { period: 'day', periodStart: '2026-12-09', parentId: week.id })
    await call(`/api/goals/${d1.id}/status`, { cookie, method: 'PATCH', body: { status: 'done' } })
    expect((await getGoal(cookie, week.id)).progress).toBe(50)
    expect((await getGoal(cookie, month.id)).progress).toBe(50)
  })

  it('uses habit-derived progress of children in the parent', async () => {
    const habit = await createHabit(cookie)
    const week = await createGoal(cookie, { period: 'week', periodStart: '2026-12-07' })
    const month = await createGoal(cookie, { period: 'month', periodStart: '2026-12-01' })
    await call(`/api/goals/${week.id}`, { cookie, method: 'PUT', body: { title: 'Tydzień', period: 'week', periodStart: '2026-12-07', parentId: month.id } })
    await createGoal(cookie, { period: 'day', periodStart: '2026-12-08', parentId: week.id, source: 'habit', habitId: habit.id, targetValue: 1 })
    await seedLog(habit.id, '2026-12-08', 'done')
    expect((await getGoal(cookie, month.id)).progress).toBe(100)
  })
})
