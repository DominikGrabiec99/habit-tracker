import { expect, loginWithPassword, shot, test, testName } from './fixtures'
import { warsawToday } from './helpers/date'
import { expectTouchTarget } from './helpers/locators'
import { clearActiveHabits, clearTasks, seedHabit, seedLog, seedTask } from './helpers/seed'

test.beforeEach(async ({ page }) => {
  await loginWithPassword(page)
  await clearActiveHabits(page)
  await clearTasks(page)
})

test.afterEach(async ({ page }) => {
  await clearActiveHabits(page)
  await clearTasks(page)
})

test('FAB na Zadaniach otwiera arkusz nowego zadania, jest 56 px i nie znika po przewinięciu', async ({ page }, testInfo) => {
  for (let i = 0; i < 14; i++) await seedTask(page, { title: testName(testInfo, `Zadanie ${i}`), date: warsawToday() })
  await page.goto('/tasks')
  const fab = page.getByRole('button', { name: 'Nowe zadanie' })
  await expect(fab).toBeVisible()
  await expectTouchTarget(fab, 'FAB')
  expect((await fab.boundingBox())!.width).toBeCloseTo(56, 0)
  await page.mouse.wheel(0, 2000)
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight))
  await expect(fab).toBeInViewport()
  // Ostatni element listy nie jest zasłonięty przez FAB ani nawigację.
  const last = page.getByRole('listitem').filter({ hasText: testName(testInfo, 'Zadanie 13') }).first()
  const lastBox = await last.boundingBox()
  const fabBox = await fab.boundingBox()
  expect(lastBox!.y + lastBox!.height).toBeLessThanOrEqual(fabBox!.y + 0.5)
  await fab.click()
  await expect(page.getByRole('dialog', { name: 'Nowe zadanie' })).toBeVisible()
})

test('FAB w Kalendarzu otwiera arkusz zadania z wybranym dniem', async ({ page }) => {
  await page.goto(`/calendar?view=day&date=${warsawToday(3)}`)
  await page.getByRole('button', { name: 'Dodaj zadanie' }).click()
  const dialog = page.getByRole('dialog', { name: 'Nowe zadanie' })
  await expect(dialog).toBeVisible()
  const [, , day] = warsawToday(3).split('-')
  await expect(dialog.getByText('Termin:').locator('..')).toContainText(String(Number(day)))
})

test('FAB na Nawykach otwiera arkusz nowego nawyku; utworzenie wraca na Dziś z widocznym nawykiem', async ({ page }, testInfo) => {
  const name = testName(testInfo, 'Stretching')
  await page.goto('/habits')
  await page.getByRole('button', { name: 'Nowy nawyk' }).click()
  const dialog = page.getByRole('dialog', { name: 'Nowy nawyk' })
  await expect(dialog).toBeVisible()
  await dialog.getByLabel('Nazwa').fill(name)
  await dialog.getByRole('button', { name: 'Dodaj nawyk' }).click()
  await expect(page).toHaveURL(/\/today$/)
  await expect(dialog).toBeHidden()
  await expect(page.getByText('Dodano nawyk')).toBeVisible()
  await expect(page.getByRole('button', { name: new RegExp(`^${name}`) })).toBeVisible()
})

test('edycja nawyku zostaje na ekranie Nawyki', async ({ page }, testInfo) => {
  const name = testName(testInfo, 'Edytowany')
  await seedHabit(page, { name })
  await page.goto('/habits')
  await page.getByRole('button', { name: /Edytuj/ }).first().click()
  const dialog = page.getByRole('dialog', { name: 'Edytuj nawyk' })
  await dialog.getByRole('button', { name: 'Zapisz zmiany' }).click()
  await expect(dialog).toBeHidden()
  await expect(page).toHaveURL(/\/habits/)
})

test('FAB na Dziś pokazuje menu Zadanie / Nawyk', async ({ page }, testInfo) => {
  await seedTask(page, { title: testName(testInfo, 'Dziś zadanie'), date: warsawToday() })
  const water = await seedHabit(page, { name: testName(testInfo, 'Warzywa'), type: 'quantity', target: 5, unit: 'porcji', step: 1 })
  await page.goto('/today')
  const fab = page.getByRole('button', { name: 'Dodaj', exact: true })
  await expect(fab).toBeVisible()
  if (testInfo.project.name === 'mobile') {
    await shot(page, testInfo, 'today-fab')
    await page.evaluate(() => localStorage.setItem('ht-theme', 'dark'))
    await page.reload()
    await expect(page.locator('html')).toHaveClass(/dark/)
    await expect(fab).toBeVisible()
    await shot(page, testInfo, 'today-fab-dark')
    await page.evaluate(() => localStorage.setItem('ht-theme', 'light'))
    await page.reload()
  }
  await fab.click()
  const menu = page.getByRole('dialog', { name: 'Dodaj' })
  await menu.getByRole('button', { name: 'Zadanie' }).click()
  await expect(page.getByRole('dialog', { name: 'Nowe zadanie' })).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toHaveCount(0)

  await fab.click()
  await page.getByRole('dialog', { name: 'Dodaj' }).getByRole('button', { name: 'Nawyk' }).click()
  await expect(page.getByRole('dialog', { name: 'Nowy nawyk' })).toBeVisible()
  expect(water).toBeGreaterThan(0)
})

test('przycisk kroku odmienia „porcja/porcje/porcji”', async ({ page }, testInfo) => {
  const one = await seedHabit(page, { name: testName(testInfo, 'Owoce'), type: 'quantity', target: 5, unit: 'porcji', step: 1 })
  const two = await seedHabit(page, { name: testName(testInfo, 'Warzywa'), type: 'quantity', target: 5, unit: 'porcji', step: 2 })
  const five = await seedHabit(page, { name: testName(testInfo, 'Zboża'), type: 'quantity', target: 10, unit: 'porcji', step: 5 })
  await seedLog(page, five, warsawToday(), { value: 0 }).catch(() => undefined)
  expect([one, two, five]).toHaveLength(3)
  await page.goto('/today')
  await expect(page.getByRole('button', { name: `Dodaj 1 porcja: ${testName(testInfo, 'Owoce')}` })).toHaveText('+1 porcja')
  await expect(page.getByRole('button', { name: `Dodaj 2 porcje: ${testName(testInfo, 'Warzywa')}` })).toHaveText('+2 porcje')
  await expect(page.getByRole('button', { name: `Dodaj 5 porcji: ${testName(testInfo, 'Zboża')}` })).toHaveText('+5 porcji')
  await expect(page.getByText('0 / 5 porcji').first()).toBeVisible()
})

test('na Dziś sekcja Nawyki ma „+” jak Zadania i otwiera arkusz nowego nawyku', async ({ page }, testInfo) => {
  await seedHabit(page, { name: testName(testInfo, 'Spacer') })
  await page.goto('/today')
  const add = page.getByRole('region', { name: 'Nawyki' }).getByRole('button', { name: 'Dodaj nawyk' })
  await expectTouchTarget(add, 'Dodaj nawyk')
  await add.click()
  await expect(page.getByRole('dialog', { name: 'Nowy nawyk' })).toBeVisible()
})
