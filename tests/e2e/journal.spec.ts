import { expect, loginWithPassword, shot, test } from './fixtures'
import { warsawToday } from './helpers/date'
import { expectTouchTarget } from './helpers/locators'
import { clearJournal, saveJournal } from './helpers/seed'

test.beforeEach(async ({ page }) => {
  await loginWithPassword(page)
  await clearJournal(page)
})

test.afterEach(async ({ page }) => {
  await page.unrouteAll({ behavior: 'ignoreErrors' })
  await clearJournal(page)
})

test('Dziennik: pusty stan z „Dodaj wpis z dziś”, zapis wpisu, lista z nastrojem i energią', async ({ page }) => {
  await page.goto('/journal')
  await expect(page.getByRole('heading', { name: 'Dziennik', level: 1 })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Dziennik jest pusty' })).toBeVisible()
  await page.getByRole('button', { name: 'Dodaj wpis z dziś' }).click()
  const sheet = page.getByRole('dialog', { name: 'Wpis z dnia' })
  await sheet.getByRole('radio', { name: 'Nastrój: 5 z 5' }).check()
  await sheet.getByRole('radio', { name: 'Energia: 2 z 5' }).check()
  await sheet.getByLabel('Notatka dnia').fill('Pierwszy wpis.')
  await sheet.getByRole('button', { name: 'Zapisz wpis' }).click()
  await expect(page.getByText('Zapisano wpis')).toBeVisible()
  await expect(sheet).toBeHidden()
  const list = page.getByRole('list', { name: 'Wpisy dziennika' })
  await expect(list.getByText('Nastrój 5/5 · Energia 2/5')).toBeVisible()
  await expect(list.getByText('Pierwszy wpis.')).toBeVisible()
})

test('Dziennik: lista dni, edycja wpisu z ostatnich 7 dni, usunięcie pustego wpisu', async ({ page }, testInfo) => {
  await saveJournal(page, warsawToday(), { mood: 4, energy: 3, note: 'Dziś dobrze.' })
  await saveJournal(page, warsawToday(-2), { mood: 2, note: 'Gorszy dzień.' })
  await saveJournal(page, warsawToday(-7), { energy: 1 })
  await page.goto('/journal')
  const list = page.getByRole('list', { name: 'Wpisy dziennika' })
  await expect(list.getByRole('listitem')).toHaveCount(3)
  await expect(list.getByRole('listitem').nth(0)).toContainText('Nastrój 4/5 · Energia 3/5')
  await expect(list.getByRole('listitem').nth(1)).toContainText('Gorszy dzień.')
  await expect(list.getByRole('listitem').nth(2)).toContainText('Energia 1/5')
  if (testInfo.project.name === 'mobile') await shot(page, testInfo, 'journal')

  const edit = list.getByRole('listitem').nth(1).getByRole('button', { name: /^Edytuj wpis/ })
  await expectTouchTarget(edit, 'edytuj wpis')
  await edit.click()
  const sheet = page.getByRole('dialog', { name: 'Wpis z dnia' })
  await expect(sheet.getByRole('radio', { name: 'Nastrój: 2 z 5' })).toBeChecked()
  await expect(sheet.getByLabel('Notatka dnia')).toHaveValue('Gorszy dzień.')
  await sheet.getByRole('radio', { name: 'Nastrój: 3 z 5' }).check()
  await sheet.getByLabel('Notatka dnia').fill('Po zastanowieniu: średnio.')
  await sheet.getByRole('button', { name: 'Zapisz wpis' }).click()
  await expect(sheet).toBeHidden()
  await expect(list.getByRole('listitem').nth(1)).toContainText('Nastrój 3/5')
  await expect(list.getByRole('listitem').nth(1)).toContainText('Po zastanowieniu: średnio.')

  // pusty wpis (API) usuwa wiersz z listy
  await saveJournal(page, warsawToday(-2), {})
  await page.reload()
  await expect(list.getByRole('listitem')).toHaveCount(2)
})

test('Dziennik: błąd wczytania z „Spróbuj ponownie”', async ({ page }) => {
  await page.route('**/api/journal', (route) => route.fulfill({ status: 500, json: { error: { code: 'INTERNAL', message: 'Błąd serwera.' } } }))
  await page.goto('/journal')
  await expect(page.getByText('Nie udało się wczytać dziennika.')).toBeVisible({ timeout: 15_000 })
  await page.unroute('**/api/journal')
  await page.getByRole('button', { name: 'Spróbuj ponownie' }).click()
  await expect(page.getByRole('heading', { name: 'Dziennik jest pusty' })).toBeVisible()
})
