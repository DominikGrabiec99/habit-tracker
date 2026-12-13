import { expect, loginWithPassword, shot, test, testName } from './fixtures'
import { warsawToday } from './helpers/date'
import { expectTouchTarget } from './helpers/locators'
import { clearActiveHabits, clearJournal, clearTasks, saveJournal, seedHabit, seedLog, seedTask } from './helpers/seed'

test.beforeEach(async ({ page }) => {
  await loginWithPassword(page)
  await clearActiveHabits(page)
  await clearTasks(page)
  await clearJournal(page)
})

test.afterEach(async ({ page }) => {
  await page.unrouteAll({ behavior: 'ignoreErrors' })
  await clearTasks(page)
  await clearJournal(page)
})

/** Nawyk z wpisami z ostatnich dni + zrobione zadania + nastrój (dane widoczne w bieżącym tygodniu i miesiącu). */
async function seedStatsData(page: import('@playwright/test').Page, testInfo: import('@playwright/test').TestInfo) {
  const habitId = await seedHabit(page, { name: testName(testInfo, 'Spacer') })
  for (const offset of [0, -1, -2]) await seedLog(page, habitId, warsawToday(offset), { status: 'done' })
  const done = await seedTask(page, { title: testName(testInfo, 'Zrobione A'), date: warsawToday(), done: true })
  const done2 = await seedTask(page, { title: testName(testInfo, 'Zrobione B'), date: warsawToday(), done: true })
  expect([done, done2]).toHaveLength(2)
  await saveJournal(page, warsawToday(), { mood: 4, energy: 3 })
}

test('Statystyki: kafle, wykresy z aria-label i tabelą danych, sekcje serii i nastroju', async ({ page }, testInfo) => {
  await seedStatsData(page, testInfo)
  await page.goto('/more')
  await page.getByRole('link', { name: 'Statystyki' }).click()
  await expect(page).toHaveURL(/\/stats$/)
  await expect(page.getByRole('heading', { name: 'Statystyki', level: 1 })).toBeVisible()
  await expect(page.getByRole('radio', { name: 'Tydzień' })).toBeChecked()

  const tiles = page.getByRole('list', { name: 'Podsumowanie okresu' })
  await expect(tiles.getByText('100%')).toBeVisible()
  await expect(tiles.getByText('realizacja nawyków')).toBeVisible()
  await expect(tiles.getByText('2', { exact: true })).toBeVisible()
  await expect(tiles.getByText('zadania zrobione')).toBeVisible()
  await expect(tiles.getByText('2 na czas · 0 po terminie')).toBeVisible()
  await expect(tiles.getByText('średni nastrój')).toBeVisible()
  await expect(tiles.getByText('4,0')).toBeVisible()
  await expect(tiles.getByText('energia 3,0')).toBeVisible()
  await expect(tiles.getByText(testName(testInfo, 'Spacer'))).toBeVisible()

  const weekdayChart = page.getByRole('img', { name: /^Realizacja nawyków wg dni tygodnia: poniedziałek (\d+%|brak danych)/ })
  await expect(weekdayChart).toBeVisible()
  await expect(weekdayChart).toHaveAttribute('aria-label', /niedziela (\d+%|brak danych)$/)
  const weekdayTable = page.getByRole('table', { name: 'Realizacja nawyków wg dni tygodnia' })
  await expect(weekdayTable.getByRole('row')).toHaveCount(8) // nagłówek + 7 dni
  await expect(page.getByRole('img', { name: /^Realizacja dzień po dniu: / })).toBeVisible()
  await expect(page.getByRole('table', { name: 'Realizacja dzień po dniu' })).toBeAttached()

  const streaks = page.getByRole('region', { name: 'Najdłuższe serie' })
  await expect(streaks.getByText(testName(testInfo, 'Spacer'))).toBeVisible()
  await expect(streaks.getByText('3 dni')).toBeVisible()
  const mood = page.getByRole('region', { name: 'Nastrój a realizacja' })
  await expect(mood.getByText('Nastrój 4')).toBeVisible()
  await expect(mood.getByText('100% · 1 dzień')).toBeVisible()
  if (testInfo.project.name === 'mobile') await shot(page, testInfo, 'stats-week')
})

test('Statystyki: przełączanie zakresu Tydzień / Miesiąc / Rok i nawigacja ← →', async ({ page }, testInfo) => {
  await seedStatsData(page, testInfo)
  await page.goto('/stats')
  const title = page.getByRole('heading', { level: 2, name: /^Tydzień \d+ · / })
  await expect(title).toBeVisible()
  const next = page.getByRole('button', { name: 'Następny tydzień' })
  await expect(next).toBeDisabled() // bieżący okres — nie ma przyszłości
  await expectTouchTarget(page.getByRole('button', { name: 'Poprzedni tydzień' }), 'poprzedni tydzień')
  await page.getByRole('button', { name: 'Poprzedni tydzień' }).click()
  await expect(next).toBeEnabled()
  const previousTitle = await title.textContent()
  await page.getByRole('button', { name: 'Wróć do bieżącego' }).click()
  await expect(title).not.toHaveText(previousTitle ?? '')

  await page.getByRole('radio', { name: 'Miesiąc' }).click()
  await expect(page.getByRole('heading', { level: 2, name: /^[A-ZŁŚŻ][a-ząćęłńóśźż]+ \d{4}$/ })).toBeVisible()
  await expect(page.getByRole('img', { name: /^Realizacja dzień po dniu: / })).toBeVisible()
  await expect(page.getByRole('list', { name: 'Podsumowanie okresu' }).getByText('zadania zrobione')).toBeVisible()
  if (testInfo.project.name === 'mobile') await shot(page, testInfo, 'stats-month')

  await page.getByRole('radio', { name: 'Rok' }).click()
  await expect(page.getByRole('heading', { level: 2, name: /^\d{4}$/ })).toBeVisible()
  await expect(page.getByRole('img', { name: /^Realizacja tydzień po tygodniu: / })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Następny rok' })).toBeDisabled()
})

test('Statystyki: stan pusty „Za mało danych — wróć po kilku dniach”', async ({ page }) => {
  await page.goto('/stats')
  await expect(page.getByRole('heading', { name: 'Za mało danych' })).toBeVisible()
  await expect(page.getByText('Za mało danych — wróć po kilku dniach.')).toBeVisible()
  // nawigacja okresu zostaje, więc można wrócić do okresu z danymi
  await expect(page.getByRole('button', { name: 'Poprzedni tydzień' })).toBeVisible()
})

test('Statystyki: błąd serwera z „Spróbuj ponownie” i brak sieci', async ({ page }, testInfo) => {
  await seedStatsData(page, testInfo)
  await page.route('**/api/stats*', (route) => route.fulfill({ status: 500, contentType: 'application/json', body: '{"error":{"code":"INTERNAL","message":"Błąd"}}' }))
  await page.goto('/stats')
  await expect(page.getByText('Nie udało się wczytać statystyk.')).toBeVisible()
  await page.unroute('**/api/stats*')
  await page.getByRole('button', { name: 'Spróbuj ponownie' }).click()
  await expect(page.getByRole('list', { name: 'Podsumowanie okresu' })).toBeVisible()

  await page.route('**/api/stats*', (route) => route.abort('connectionfailed'))
  await page.getByRole('radio', { name: 'Miesiąc' }).click()
  await expect(page.getByText('Brak połączenia z internetem.')).toBeVisible()
})
