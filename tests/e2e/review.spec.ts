import { expect, loginWithPassword, shot, test, testName } from './fixtures'
import { deleteGoals, seedGoal, weekStart } from './goal-helpers'
import { clearActiveHabits, expectTouchTarget, seedHabit, seedLog, warsawToday } from './habit-helpers'
import { clearTasks, seedTask } from './task-helpers'

const ORIGIN = { Origin: 'http://localhost:5174' }
let goalIds: number[] = []

function addWeeks(day: string, weeks: number): string {
  const d = new Date(`${day}T00:00:00Z`)
  return new Date(d.getTime() + weeks * 7 * 86_400_000).toISOString().slice(0, 10)
}

async function clearReviews(page: import('@playwright/test').Page) {
  for (let i = 0; i < 4; i++) {
    const r = await page.request.put(`/api/reviews/${addWeeks(weekStart(warsawToday()), -i)}`, { headers: ORIGIN, data: {} })
    expect(r.ok(), await r.text()).toBe(true)
  }
}

async function cleanupGoals(page: import('@playwright/test').Page) {
  for (const start of [weekStart(warsawToday()), addWeeks(weekStart(warsawToday()), 1)]) {
    const res = await page.request.get(`/api/goals?period=week&start=${start}`)
    const items = ((await res.json()) as { items: { id: number }[] }).items
    await deleteGoals(page, items.map((g) => g.id))
  }
}

test.beforeEach(async ({ page }) => {
  goalIds = []
  await loginWithPassword(page)
  await clearActiveHabits(page)
  await clearTasks(page)
  await clearReviews(page)
  await cleanupGoals(page)
})

test.afterEach(async ({ page }) => {
  await page.unrouteAll({ behavior: 'ignoreErrors' })
  await clearTasks(page)
  await clearReviews(page)
  await cleanupGoals(page)
  await deleteGoals(page, goalIds)
})

test('Przegląd: wejście z adresu /review, liczby tygodnia, cele tygodnia i zapis pól', async ({ page }, testInfo) => {
  const habitId = await seedHabit(page, { name: testName(testInfo, 'Czytanie') })
  await seedLog(page, habitId, warsawToday(), { status: 'done' })
  await seedTask(page, { title: testName(testInfo, 'Zrobione'), date: warsawToday(), done: true })
  await seedTask(page, { title: testName(testInfo, 'Otwarte'), date: warsawToday() })
  goalIds.push(await seedGoal(page, { title: testName(testInfo, 'Cel tygodnia'), targetValue: 4, currentValue: 1 }))

  await page.goto('/review')
  await expect(page.getByRole('heading', { name: 'Przegląd tygodnia', level: 1 })).toBeVisible()
  await expect(page.getByRole('heading', { level: 2, name: /^Tydzień \d+ · / })).toBeVisible()
  const numbers = page.getByRole('list', { name: 'Liczby tygodnia' })
  await expect(numbers.getByText('100%')).toBeVisible()
  await expect(numbers.getByText('zadania zrobione')).toBeVisible()
  await expect(numbers.getByText('zadania niezrobione')).toBeVisible()
  const goals = page.getByRole('list', { name: 'Cele tygodnia' })
  await expect(goals.getByText(testName(testInfo, 'Cel tygodnia'))).toBeVisible()
  await expect(goals.getByText('25%')).toBeVisible()

  await page.getByLabel('Co poszło dobrze').fill('Regularne czytanie.')
  await page.getByLabel('Co poprawić').fill('Wcześniej spać.')
  await page.getByRole('button', { name: 'Zapisz przegląd' }).click()
  await expect(page.getByText('Zapisano przegląd tygodnia')).toBeVisible()
  if (testInfo.project.name === 'mobile') await shot(page, testInfo, 'weekly-review')

  await page.reload()
  await expect(page.getByLabel('Co poszło dobrze')).toHaveValue('Regularne czytanie.')
  await expect(page.getByLabel('Co poprawić')).toHaveValue('Wcześniej spać.')
})

test('Przegląd: dodanie celu na przyszły tydzień jest widoczne w /goals', async ({ page }, testInfo) => {
  const title = testName(testInfo, 'Trzy treningi')
  await page.goto('/review')
  await expect(page.getByText('Nie masz jeszcze celów na przyszły tydzień.')).toBeVisible()
  await page.getByRole('button', { name: 'Dodaj cel', exact: true }).click()
  await expect(page.getByText('Podaj tytuł celu.')).toBeVisible()
  await page.getByLabel('Nowy cel na przyszły tydzień').fill(title)
  await page.getByRole('button', { name: 'Dodaj cel', exact: true }).click()
  await expect(page.getByRole('list', { name: 'Cele na przyszły tydzień' }).getByText(title)).toBeVisible()
  await expect(page.getByLabel('Nowy cel na przyszły tydzień')).toHaveValue('')

  await page.goto('/goals')
  await page.getByRole('button', { name: 'Następny tydzień' }).click()
  await expect(page.getByRole('list', { name: 'Cele okresu' }).getByText(title)).toBeVisible()
})

test('Przegląd: edycja poprzedniego tygodnia, ← → i granice 4 ostatnich tygodni', async ({ page }) => {
  await page.goto('/review')
  await expect(page.getByRole('button', { name: 'Następny tydzień' })).toBeDisabled()
  await expectTouchTarget(page.getByRole('button', { name: 'Poprzedni tydzień' }), 'poprzedni tydzień')
  await page.getByRole('button', { name: 'Poprzedni tydzień' }).click()
  await expect(page.getByRole('button', { name: 'Następny tydzień' })).toBeEnabled()
  await page.getByLabel('Co poszło dobrze').fill('Dobry poprzedni tydzień.')
  await page.getByRole('button', { name: 'Zapisz przegląd' }).click()
  await expect(page.getByText('Zapisano przegląd tygodnia')).toBeVisible()

  await page.getByRole('button', { name: 'Wróć do bieżącego' }).click()
  await expect(page.getByLabel('Co poszło dobrze')).toHaveValue('')
  await page.getByRole('button', { name: 'Poprzedni tydzień' }).click()
  await expect(page.getByLabel('Co poszło dobrze')).toHaveValue('Dobry poprzedni tydzień.')

  await page.getByRole('button', { name: 'Poprzedni tydzień' }).click()
  await page.getByRole('button', { name: 'Poprzedni tydzień' }).click()
  await expect(page.getByRole('button', { name: 'Poprzedni tydzień' })).toBeDisabled() // 4. tydzień wstecz
})

test('Przegląd: błąd wczytania z „Spróbuj ponownie” i błąd zapisu', async ({ page }) => {
  await page.route(/\/api\/reviews\/\d{4}-\d{2}-\d{2}$/, (route) =>
    route.request().method() === 'GET'
      ? route.fulfill({ status: 500, contentType: 'application/json', body: '{"error":{"code":"INTERNAL","message":"Błąd"}}' })
      : route.continue(),
  )
  await page.goto('/review')
  await expect(page.getByText('Nie udało się wczytać przeglądu.')).toBeVisible()
  await page.unroute(/\/api\/reviews\/\d{4}-\d{2}-\d{2}$/)
  await page.getByRole('button', { name: 'Spróbuj ponownie' }).click()
  await expect(page.getByLabel('Co poszło dobrze')).toBeVisible()

  await page.route(/\/api\/reviews\/\d{4}-\d{2}-\d{2}$/, (route) => route.abort('connectionfailed'))
  await page.getByLabel('Co poszło dobrze').fill('x')
  await page.getByRole('button', { name: 'Zapisz przegląd' }).click()
  await expect(page.getByText('Brak połączenia z internetem. Spróbuj ponownie.')).toBeVisible()
})
