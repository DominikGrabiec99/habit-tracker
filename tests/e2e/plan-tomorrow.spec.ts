import { expect, loginWithPassword, shot, test, testName } from './fixtures'
import { warsawToday } from './helpers/date'
import { top3 } from './helpers/locators'
import { clearActiveHabits, clearPlan, clearTasks, seedTask } from './helpers/seed'

const tomorrow = () => warsawToday(1)

test.beforeEach(async ({ page }) => {
  await loginWithPassword(page)
  await clearActiveHabits(page)
  await clearTasks(page)
  await clearPlan(page)
  await clearPlan(page, tomorrow())
})

test.afterEach(async ({ page }) => {
  await page.unrouteAll({ behavior: 'ignoreErrors' })
  await clearPlan(page, tomorrow())
  await clearTasks(page)
})

test('„Zaplanuj jutro” na Dziś: Top 3 na jutro, Dziś bez zmian, widoczne w Kalendarzu', async ({ page }, testInfo) => {
  const [a, b, today] = ['Raport na jutro', 'Telefon jutro', 'Dzisiejsze'].map((t) => testName(testInfo, t)) as [string, string, string]
  await seedTask(page, { title: a, date: tomorrow() })
  await seedTask(page, { title: b, date: tomorrow() })
  await seedTask(page, { title: today, date: warsawToday() })
  await page.goto('/today')

  await top3(page).getByRole('button', { name: 'Zaplanuj jutro' }).click()
  const sheet = page.getByRole('dialog', { name: 'Zaplanuj dzień' })
  await expect(sheet.getByRole('button', { name: 'Jutro' })).toHaveAttribute('aria-pressed', 'true')
  await expect(sheet.getByLabel('Inny dzień')).toHaveValue(tomorrow())
  await expect(sheet.getByRole('checkbox', { name: a })).toBeVisible()
  await expect(sheet.getByRole('checkbox', { name: today })).toHaveCount(0)
  await sheet.getByRole('checkbox', { name: b }).click()
  await sheet.getByRole('checkbox', { name: a }).click()
  if (testInfo.project.name === 'mobile') await shot(page, testInfo, 'plan-tomorrow')
  await sheet.getByRole('button', { name: 'Zapisz Top 3' }).click()
  await expect(page.getByText('Zapisano plan dnia')).toBeVisible()
  await expect(sheet).toBeHidden()

  // Dziś nadal pokazuje plan na dziś (pusty), nie jutrzejszy.
  await expect(top3(page).getByText('Wybierz do trzech najważniejszych rzeczy na dziś.')).toBeVisible()

  await page.goto(`/calendar?view=day&date=${tomorrow()}`)
  const section = page.getByRole('region', { name: 'Top 3' })
  const rows = section.getByRole('listitem')
  await expect(rows).toHaveCount(2)
  await expect(rows.nth(0)).toContainText(b)
  await expect(rows.nth(1)).toContainText(a)

  // „Zaplanuj” w Kalendarzu otwiera arkusz z tym dniem i zaznaczonym planem.
  await section.getByRole('button', { name: 'Zaplanuj' }).click()
  const again = page.getByRole('dialog', { name: 'Zaplanuj dzień' })
  await expect(again.getByLabel('Inny dzień')).toHaveValue(tomorrow())
  await expect(again.getByRole('checkbox', { name: a })).toBeChecked()
  await expect(again.getByRole('checkbox', { name: b })).toBeChecked()
})

test('Kalendarz: wybór dnia w arkuszu planu (data spoza dziś/jutro) i brak „Zaplanuj” w przeszłości', async ({ page }, testInfo) => {
  const title = testName(testInfo, 'Za tydzień')
  const day = warsawToday(7)
  await seedTask(page, { title, date: day })
  await page.goto(`/calendar?view=day&date=${warsawToday(-1)}`)
  await expect(page.getByRole('region', { name: 'Top 3' }).getByRole('button', { name: 'Zaplanuj' })).toHaveCount(0)

  await page.goto(`/calendar?view=day&date=${warsawToday()}`)
  await page.getByRole('region', { name: 'Top 3' }).getByRole('button', { name: 'Zaplanuj' }).click()
  const sheet = page.getByRole('dialog', { name: 'Zaplanuj dzień' })
  await sheet.getByLabel('Inny dzień').fill(day)
  await sheet.getByRole('checkbox', { name: title }).click()
  await sheet.getByRole('button', { name: 'Zapisz Top 3' }).click()
  await expect(page.getByText('Zapisano plan dnia')).toBeVisible()

  await page.goto(`/calendar?view=day&date=${day}`)
  await expect(page.getByRole('region', { name: 'Top 3' }).getByRole('listitem')).toContainText(title)
  await clearPlan(page, day)
})
