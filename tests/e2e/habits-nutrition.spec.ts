import { expect, loginWithPassword, shot, test, testName } from './fixtures'
import { warsawToday } from './helpers/date'
import { clearActiveHabits, seedHabit, seedLog } from './helpers/seed'

test.beforeEach(async ({ page }) => {
  await loginWithPassword(page)
  await clearActiveHabits(page)
})

/** Nawyk ilościowy z 7 pełnymi dniami (dziś − 7 … dziś − 1) na poziomie celu. */
async function seedWeekAtTarget(page: import('@playwright/test').Page, name: string): Promise<number> {
  const id = await seedHabit(page, { name, type: 'quantity', target: 2000, unit: 'ml', step: 250 })
  for (let offset = -7; offset <= -1; offset++) await seedLog(page, id, warsawToday(offset), { value: 2000 })
  return id
}

test('szablon „Woda” wypełnia formularz, wszystko można zmienić, nawyk trafia na Dziś', async ({ page }, testInfo) => {
  const name = testName(testInfo, 'Woda')
  await page.goto('/habits')
  await page.getByRole('button', { name: 'Nowy nawyk' }).click()
  const dialog = page.getByRole('dialog', { name: 'Nowy nawyk' })
  await expect(dialog.getByText('Szybki start: żywienie')).toBeVisible()
  await dialog.getByRole('button', { name: 'Woda', exact: true }).click()

  await expect(dialog.getByLabel('Nazwa')).toHaveValue('Woda')
  await expect(dialog.getByRole('textbox', { name: 'Cel' })).toHaveValue('2000')
  await expect(dialog.getByRole('textbox', { name: 'Jednostka' })).toHaveValue('ml')
  await expect(dialog.getByRole('textbox', { name: 'Krok' })).toHaveValue('250')
  await expect(dialog.getByLabel('Kategoria (opcjonalnie)')).toHaveValue('Żywienie')
  await expect(dialog.getByRole('button', { name: 'Szklanka wody' })).toHaveAttribute('aria-pressed', 'true')
  if (testInfo.project.name === 'mobile') await shot(page, testInfo, 'habit-templates')

  await dialog.getByLabel('Nazwa').fill(name)
  await dialog.getByRole('textbox', { name: 'Krok' }).fill('200')
  await dialog.getByRole('button', { name: 'Dodaj nawyk' }).click()
  await expect(page.getByText('Dodano nawyk')).toBeVisible()

  await page.goto('/today')
  await expect(page.getByRole('button', { name: `Dodaj 200 ml: ${name}` })).toBeVisible()
  await expect(page.getByText('0 / 2 l')).toBeVisible()
})

test('arkusz wpisu: chipy +krok, +2×krok, +4×krok i „Do celu”', async ({ page }, testInfo) => {
  const name = testName(testInfo, 'Woda')
  await seedHabit(page, { name, type: 'quantity', target: 2000, unit: 'ml', step: 250 })
  await page.goto('/today')

  await page.getByRole('button', { name: `Więcej opcji: ${name}` }).click()
  const sheet = page.getByRole('dialog', { name })
  const chips = sheet.getByRole('group', { name: 'Szybkie kwoty' })
  await expect(chips.getByRole('button')).toHaveText(['+250 ml', '+500 ml', '+1000 ml', 'Do celu'])
  await chips.getByRole('button', { name: '+500 ml' }).click()
  await expect(sheet).toBeHidden()
  await expect(page.getByText('0,5 / 2 l')).toBeVisible()

  await page.getByRole('button', { name: `Więcej opcji: ${name}` }).click()
  await page.getByRole('dialog', { name }).getByRole('button', { name: '+1000 ml' }).click()
  await expect(page.getByText('1,5 / 2 l')).toBeVisible()

  await page.getByRole('button', { name: `Więcej opcji: ${name}` }).click()
  await page.getByRole('dialog', { name }).getByRole('button', { name: 'Do celu' }).click()
  await expect(page.getByText('2 / 2 l')).toBeVisible()
})

test('szczegóły nawyku: wykres postępu z linią celu, zakresy i stan „Za mało danych”', async ({ page }, testInfo) => {
  const name = testName(testInfo, 'Woda')
  const id = await seedHabit(page, { name, type: 'quantity', target: 2000, unit: 'ml', step: 250 })
  await page.goto(`/habits?habit=${id}`)
  const detail = page.getByLabel(`Szczegóły: ${name}`)
  const progress = detail.getByRole('region', { name: 'Postęp w czasie' })
  await expect(progress.getByText('Za mało danych — wróć po kilku dniach.')).toBeVisible()

  for (let offset = -5; offset <= -1; offset++) await seedLog(page, id, warsawToday(offset), { value: 1000 + 250 * (offset + 5) })
  await page.reload()
  const chart = progress.getByRole('img', { name: /^Wartości dzienne: / })
  await expect(chart).toBeVisible()
  await expect(progress.getByTestId('chart-reference')).toBeAttached()
  await expect(progress.getByRole('table', { name: 'Wartości dzienne' })).toBeAttached()
  await expect(progress.getByText('średnia dzienna')).toBeVisible()
  await expect(progress.getByText('dni z osiągniętym celem')).toBeVisible()
  if (testInfo.project.name === 'mobile') await shot(page, testInfo, 'habit-quantity-progress')

  await progress.getByRole('radio', { name: '12 tygodni' }).click()
  await expect(progress.getByRole('img', { name: /^Średnia dzienna w tygodniach: / })).toBeVisible()
})

test('propozycja podniesienia celu: szczegóły i karta Dziś, zamknięcie i akceptacja', async ({ page }, testInfo) => {
  const name = testName(testInfo, 'Woda')
  const id = await seedWeekAtTarget(page, name)

  await page.goto('/today')
  const todayNotice = page.getByRole('region', { name: `Propozycja celu: ${name}` })
  await expect(todayNotice).toContainText('cel osiągany od tygodnia — podnieść do 2250 ml?')
  await todayNotice.getByRole('button', { name: `Zamknij propozycję: ${name}` }).click()
  await expect(todayNotice).toBeHidden()
  await page.reload()
  await expect(page.getByRole('button', { name: `Dodaj 250 ml: ${name}` })).toBeVisible()
  await expect(page.getByRole('region', { name: `Propozycja celu: ${name}` })).toBeHidden()

  await page.goto(`/habits?habit=${id}`)
  const notice = page.getByLabel(`Szczegóły: ${name}`).getByRole('region', { name: `Propozycja celu: ${name}` })
  await expect(notice).toContainText('podnieść do 2250 ml?')
  await notice.getByRole('button', { name: 'Podnieś' }).click()
  await expect(page.getByText('Podniesiono cel do 2250 ml')).toBeVisible()
  await expect(notice).toBeHidden()

  await page.goto('/today')
  await expect(page.getByText('0 / 2,25 l')).toBeVisible()
})

test('Statystyki: sekcja „Nawyki ilościowe” ze średnią dzienną vs cel', async ({ page }, testInfo) => {
  const name = testName(testInfo, 'Woda')
  const id = await seedHabit(page, { name, type: 'quantity', target: 2000, unit: 'ml', step: 250 })
  await seedLog(page, id, warsawToday(), { value: 1000 })
  await page.goto('/stats')
  const section = page.getByRole('region', { name: 'Nawyki ilościowe' })
  await expect(section).toBeVisible()
  const item = section.getByRole('listitem').filter({ hasText: name })
  await expect(item).toContainText('1000 / 2000 ml · 50% celu')
  await expect(item.getByRole('progressbar', { name: `${name}: 50% celu` })).toBeVisible()
})
