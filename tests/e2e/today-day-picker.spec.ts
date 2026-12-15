import { expect, loginWithPassword, shot, test, testName } from './fixtures'
import { warsawToday } from './helpers/date'
import { boolCard } from './helpers/locators'
import { clearActiveHabits, clearTasks, seedHabit, seedLog, seedTask } from './helpers/seed'
import { capitalizeFirst, formatDayLongPl, startOfWeek, weekdayIndex } from '../../src/shared/date'

test.beforeEach(async ({ page }) => {
  await loginWithPassword(page)
  await clearActiveHabits(page)
  await clearTasks(page)
})

test.afterEach(async ({ page }) => {
  await clearActiveHabits(page)
  await clearTasks(page)
})

/** Tapnięcie dnia w pasku tygodnia (w razie potrzeby po przejściu do sąsiedniego tygodnia strzałką). */
async function pickDay(page: import('@playwright/test').Page, day: string) {
  const strip = page.getByRole('navigation', { name: 'Wybór dnia' })
  const button = strip.getByRole('button', { name: capitalizeFirst(formatDayLongPl(day)), exact: true })
  const today = warsawToday()
  await expect(strip).toBeVisible()
  if (startOfWeek(day) !== startOfWeek(today)) {
    await strip.getByRole('button', { name: day > today ? 'Następny tydzień' : 'Poprzedni tydzień' }).click()
  }
  await button.click()
}

test('pasek tygodnia: dziś wyróżnione, 7 dni, URL bez date', async ({ page }, testInfo) => {
  await page.goto('/today')
  const strip = page.getByRole('navigation', { name: 'Wybór dnia' })
  await expect(page.getByRole('heading', { name: 'Dziś', level: 1 })).toBeVisible()
  await expect(strip.getByRole('listitem')).toHaveCount(7)
  await expect(strip.getByRole('button', { name: capitalizeFirst(formatDayLongPl(warsawToday())), exact: true })).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByRole('button', { name: 'Wróć do dziś' })).toHaveCount(0)
  for (const label of ['Poprzedni tydzień', 'Następny tydzień']) {
    const box = await strip.getByRole('button', { name: label }).boundingBox()
    expect(box!.width).toBeGreaterThanOrEqual(44)
  }
  if (testInfo.project.name === 'mobile') await shot(page, testInfo, 'today-day-picker')
})

test('jutro: nawyki wg harmonogramu i zadania jutra, odhaczenie nawyku wyłączone', async ({ page }, testInfo) => {
  const tomorrow = warsawToday(1)
  const daily = testName(testInfo, 'Czytanie')
  const notTomorrow = testName(testInfo, 'Inny dzień tygodnia')
  const task = testName(testInfo, 'Zadanie na jutro')
  const todayTask = testName(testInfo, 'Zadanie na dziś')
  await seedHabit(page, { name: daily })
  await seedHabit(page, { name: notTomorrow, schedule: { type: 'weekdays', days: [(weekdayIndex(tomorrow) + 3) % 7] } })
  await seedTask(page, { title: task, date: tomorrow })
  await seedTask(page, { title: todayTask, date: warsawToday() })

  await page.goto('/today')
  await pickDay(page, tomorrow)
  await expect(page).toHaveURL(new RegExp(`/today\\?date=${tomorrow}$`))
  await expect(page.getByRole('heading', { name: 'Jutro', level: 1 })).toBeVisible()
  const card = boolCard(page, daily)
  await expect(card).toBeDisabled()
  await expect(card).toHaveAttribute('title', 'Odhaczysz w tym dniu')
  await expect(boolCard(page, notTomorrow)).toHaveCount(0)
  await expect(page.getByRole('list', { name: 'Zadania na jutro' }).getByRole('button', { name: task })).toBeVisible()
  await expect(page.getByText(todayTask)).toHaveCount(0)
  await expect(page.getByRole('heading', { name: 'Zaległe' })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Podsumuj dzień' })).toHaveCount(0)
  if (testInfo.project.name === 'mobile') await shot(page, testInfo, 'today-tomorrow')

  // „Wróć do dziś”
  await page.getByRole('button', { name: 'Wróć do dziś' }).click()
  await expect(page).toHaveURL(/\/today$/)
  await expect(page.getByRole('heading', { name: 'Dziś', level: 1 })).toBeVisible()
  await expect(page.getByText(todayTask)).toBeVisible()
  await expect(boolCard(page, daily)).toBeEnabled()
})

test('wczoraj: odhaczanie nawyku działa (optimistic) na wybranym dniu', async ({ page }, testInfo) => {
  const yesterday = warsawToday(-1)
  const name = testName(testInfo, 'Medytacja')
  const id = await seedHabit(page, { name })
  await seedLog(page, id, yesterday, { status: 'done' }) // obniża dzień startu nawyku, więc jest widoczny wczoraj

  await page.goto('/today')
  await pickDay(page, yesterday)
  await expect(page.getByRole('heading', { name: 'Wczoraj', level: 1 })).toBeVisible()
  const card = boolCard(page, name)
  await expect(card).toBeEnabled()
  await expect(card).toHaveAttribute('aria-pressed', 'true')
  const saved = page.waitForResponse((r) => r.url().includes(`/api/habits/${id}/logs/${yesterday}`) && r.request().method() === 'DELETE')
  await card.click()
  await expect(card).toHaveAttribute('aria-pressed', 'false') // od razu, przed odpowiedzią serwera
  expect((await saved).status()).toBeLessThan(300)
  await page.reload()
  await expect(boolCard(page, name)).toHaveAttribute('aria-pressed', 'false')
  // Dziś nie zostało ruszone.
  await page.getByRole('button', { name: 'Wróć do dziś' }).click()
  await expect(boolCard(page, name)).toHaveAttribute('aria-pressed', 'false')
})

test('URL ?date: odświeżenie i „wstecz” zachowują dzień, niepoprawna data = dziś', async ({ page }) => {
  const tomorrow = warsawToday(1)
  await page.goto('/today')
  await pickDay(page, tomorrow)
  await expect(page.getByRole('heading', { name: 'Jutro', level: 1 })).toBeVisible()
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Jutro', level: 1 })).toBeVisible()
  await page.goBack()
  await expect(page).toHaveURL(/\/today$/)
  await expect(page.getByRole('heading', { name: 'Dziś', level: 1 })).toBeVisible()
  await page.goto(`/today?date=${warsawToday(45)}`)
  await expect(page.getByRole('heading', { name: 'Dziś', level: 1 })).toBeVisible()
  // Strzałki przełączają tydzień (ten sam dzień tygodnia).
  await page.goto(`/today?date=${warsawToday(7)}`)
  await page.getByRole('button', { name: 'Poprzedni tydzień' }).click()
  await expect(page).toHaveURL(/\/today$/)
})

test('nowe zadanie z FAB trafia na wybrany dzień', async ({ page }, testInfo) => {
  const day = warsawToday(2)
  const title = testName(testInfo, 'Zadanie z FAB na wybrany dzień')
  await page.goto('/today')
  await pickDay(page, day)
  await page.getByRole('button', { name: 'Dodaj', exact: true }).click()
  await page.getByRole('dialog', { name: 'Dodaj' }).getByRole('button', { name: 'Zadanie' }).click()
  const dialog = page.getByRole('dialog', { name: 'Nowe zadanie' })
  await expect(dialog.getByText('Termin:')).toBeVisible()
  await dialog.getByLabel('Tytuł').fill(title)
  await dialog.getByRole('button', { name: 'Dodaj', exact: true }).click()
  await expect(page.getByText('Dodano zadanie')).toBeVisible()
  await expect(page.getByRole('list', { name: 'Zadania na ten dzień' }).getByRole('button', { name: title })).toBeVisible()
  await page.getByRole('button', { name: 'Wróć do dziś' }).click()
  await expect(page.getByText(title)).toHaveCount(0)
})

test('pole daty ma tę samą wysokość co zwykłe pole tekstowe', async ({ page }) => {
  await page.goto('/today')
  await page.getByRole('button', { name: 'Dodaj zadanie' }).first().click()
  await page.getByRole('dialog', { name: 'Nowe zadanie' }).getByRole('button', { name: 'Więcej opcji' }).click()
  const dialog = page.getByRole('dialog', { name: 'Nowe zadanie' })
  const heights = await Promise.all(
    ['Tytuł', 'Data', 'Godzina'].map(async (label) => (await dialog.getByLabel(label, { exact: true }).boundingBox())!.height),
  )
  expect(heights[1]).toBeCloseTo(heights[0]!, 0)
  expect(heights[2]).toBeCloseTo(heights[0]!, 0)
})
