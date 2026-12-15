import { expect, loginWithPassword, shot, test, testName } from './fixtures'
import { warsawToday } from './helpers/date'
import { clearActiveHabits, clearPlan, clearTags, clearTasks, seedTag, seedTask } from './helpers/seed'

const tomorrow = () => warsawToday(1)

test.beforeEach(async ({ page }) => {
  await loginWithPassword(page)
  await clearActiveHabits(page)
  await clearTasks(page)
  await clearTags(page)
  await clearPlan(page)
  await clearPlan(page, tomorrow())
})

test.afterEach(async ({ page }) => {
  await page.unrouteAll({ behavior: 'ignoreErrors' })
  await clearPlan(page, tomorrow())
  await clearTasks(page)
  await clearTags(page)
})

test('„Skopiuj dzień” na Dziś: arkusz, toast z „Pokaż”, zadania w Kalendarzu, brak duplikatów przy ponownym kliknięciu', async ({ page }, testInfo) => {
  const [a, b, rec] = ['Zadanie A', 'Zadanie B', 'Powtarzane'].map((t) => testName(testInfo, t)) as [string, string, string]
  const tag = await seedTag(page, testName(testInfo, 'dom'))
  await seedTask(page, { title: a, date: warsawToday(), startTime: '10:00', tagIds: [tag], subtasks: ['Krok 1', 'Krok 2'] })
  await seedTask(page, { title: b, date: warsawToday(), done: true })
  await seedTask(page, { title: rec, date: warsawToday(), recurrence: { type: 'daily' } })
  await page.goto('/today')

  await page.getByRole('button', { name: 'Skopiuj dzień' }).click()
  const sheet = page.getByRole('dialog', { name: 'Skopiuj dzień' })
  await expect(sheet.getByText('Skopiowane zadania zostaną dodane')).toBeVisible()
  await expect(sheet.getByRole('button', { name: 'Jutro' })).toHaveAttribute('aria-pressed', 'true')
  await expect(sheet.getByText('Skopiujesz 2 zadania.')).toBeVisible()
  if (testInfo.project.name === 'mobile') await shot(page, testInfo, 'copy-day')
  await sheet.getByRole('button', { name: 'Skopiuj', exact: true }).click()

  await expect(page.getByText('Skopiowano 2 zadania na jutro')).toBeVisible()
  await expect(sheet).toBeHidden()
  await page.getByRole('button', { name: 'Pokaż' }).click()
  await expect(page).toHaveURL(new RegExp(`/calendar\\?.*date=${tomorrow()}`))
  await expect(page.getByRole('button', { name: new RegExp(`^${b}`) })).toBeVisible()
  await expect(page.getByRole('button', { name: new RegExp(a) })).toBeVisible()
  await expect(page.getByRole('button', { name: new RegExp(rec) })).toHaveCount(0)

  // Skopiowane zadanie ma podzadania i tag, a „zrobione” wróciło jako niezrobione.
  const tomorrowTasks = await (await page.request.get(`/api/calendar?from=${tomorrow()}&to=${tomorrow()}`)).json() as {
    items: { id: number; title: string; status: string; tagIds: number[]; subtaskCount: { total: number } }[]
  }
  const copiedA = tomorrowTasks.items.find((t) => t.title === a)
  expect(copiedA).toMatchObject({ status: 'todo', tagIds: [tag], subtaskCount: { total: 2 } })
  expect(tomorrowTasks.items.find((t) => t.title === b)?.status).toBe('todo')

  // Drugi raz: nic nowego (duplikaty pominięte).
  await page.goto('/today')
  await page.getByRole('button', { name: 'Skopiuj dzień' }).click()
  await page.getByRole('dialog', { name: 'Skopiuj dzień' }).getByRole('button', { name: 'Skopiuj', exact: true }).click()
  await expect(page.getByText(/Nic nie skopiowano/)).toBeVisible()
  const again = await (await page.request.get(`/api/calendar?from=${tomorrow()}&to=${tomorrow()}`)).json() as { items: unknown[] }
  expect(again.items).toHaveLength(2)
})

test('Kalendarz, widok dnia: „Skopiuj dzień” na wybrany dzień, błąd serwera pokazuje komunikat i „Spróbuj ponownie”', async ({ page }, testInfo) => {
  const title = testName(testInfo, 'Z kalendarza')
  const target = warsawToday(2)
  await seedTask(page, { title, date: warsawToday() })
  await page.goto(`/calendar?view=day&date=${warsawToday()}`)
  await page.getByRole('button', { name: 'Skopiuj dzień' }).click()
  const sheet = page.getByRole('dialog', { name: 'Skopiuj dzień' })
  await sheet.getByRole('button', { name: 'Pojutrze' }).click()
  await expect(sheet.getByLabel('Inny dzień')).toHaveValue(target)

  let fail = true
  await page.route('**/api/tasks/copy-day', async (route) => {
    if (fail) {
      fail = false
      await route.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ error: { code: 'INTERNAL', message: 'Coś poszło nie tak. Spróbuj ponownie.' } }) })
    } else await route.continue()
  })
  await sheet.getByRole('button', { name: 'Skopiuj', exact: true }).click()
  await expect(sheet.getByRole('alert')).toContainText('Coś poszło nie tak')
  await sheet.getByRole('button', { name: 'Spróbuj ponownie' }).click()
  await expect(page.getByText('Skopiowano 1 zadanie na')).toBeVisible()

  await page.goto(`/calendar?view=day&date=${target}`)
  await expect(page.getByRole('button', { name: new RegExp(title) })).toBeVisible()
})

test('„Skopiuj dzień” kopiuje też Top 3 na dzień docelowy', async ({ page }, testInfo) => {
  const title = testName(testInfo, 'Plan do skopiowania')
  const id = await seedTask(page, { title, date: warsawToday() })
  const put = await page.request.put(`/api/plan/${warsawToday()}`, { headers: { Origin: 'http://localhost:5174' }, data: { items: [{ taskId: id }] } })
  expect(put.ok()).toBe(true)
  await page.goto('/today')
  await page.getByRole('button', { name: 'Skopiuj dzień' }).click()
  await page.getByRole('dialog', { name: 'Skopiuj dzień' }).getByRole('button', { name: 'Skopiuj', exact: true }).click()
  await expect(page.getByText('Skopiowano 1 zadanie na jutro')).toBeVisible()

  await page.goto(`/calendar?view=day&date=${tomorrow()}`)
  await expect(page.getByRole('region', { name: 'Top 3' }).getByRole('listitem')).toContainText(title)
})
