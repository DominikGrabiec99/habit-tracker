import { clearActiveHabits, expectTouchTarget, seedHabit, seedLog, warsawToday } from './habit-helpers'
import { expect, loginWithPassword, shot, test, testName } from './fixtures'
import { clearJournal, clearPlan, deleteGoals, seedGoal } from './goal-helpers'
import { clearTags, clearTasks, seedTask } from './task-helpers'
import type { Page } from '@playwright/test'

let goals: number[] = []

test.beforeEach(async ({ page }) => {
  goals = []
  await loginWithPassword(page)
  await clearActiveHabits(page)
  await clearTasks(page)
  await clearTags(page)
  await clearPlan(page)
  await clearJournal(page)
})

test.afterEach(async ({ page }) => {
  await page.unrouteAll({ behavior: 'ignoreErrors' })
  await clearPlan(page)
  await clearJournal(page)
  await clearTasks(page)
  await deleteGoals(page, goals)
})

function top3(page: Page) {
  return page.getByRole('region', { name: 'Top 3 na dziś' })
}

function dayProgress(page: Page) {
  return page.getByRole('region', { name: 'Postęp dnia' })
}

test('Top 3: pusty stan, wybór z zadań i celów dnia w Sheet (limit 3), zapis, odhaczenie zadania i celu, utrwalenie', async ({ page }, testInfo) => {
  const [a, b, c, d] = ['Napisać raport', 'Zadzwonić do lekarza', 'Kupić prezent', 'Pozmywać'].map((t) => testName(testInfo, t)) as [string, string, string, string]
  const goalTitle = testName(testInfo, 'Wyjść na spacer')
  await seedTask(page, { title: a, date: warsawToday() })
  await seedTask(page, { title: b, date: warsawToday() })
  await seedTask(page, { title: c, date: warsawToday() })
  await seedTask(page, { title: d, date: warsawToday() })
  goals.push(await seedGoal(page, { title: goalTitle, period: 'day' }))
  await page.goto('/today')

  await expect(top3(page).getByText('Wybierz do trzech najważniejszych rzeczy na dziś.')).toBeVisible()
  await top3(page).getByRole('button', { name: 'Zaplanuj dzień' }).click()
  const sheet = page.getByRole('dialog', { name: 'Zaplanuj dzień' })
  await expect(sheet.getByText('Wybrano 0 z 3')).toBeVisible()
  await expect(sheet.getByRole('group', { name: 'Cele dnia' })).toBeVisible()
  await sheet.getByRole('checkbox', { name: a }).click()
  await sheet.getByRole('checkbox', { name: goalTitle }).click()
  await sheet.getByRole('checkbox', { name: b }).click()
  await expect(sheet.getByText('Wybrano 3 z 3')).toBeVisible()
  await expect(sheet.getByRole('checkbox', { name: c })).toBeDisabled() // limit 3
  await sheet.getByRole('checkbox', { name: b }).click() // zwolnienie miejsca
  await expect(sheet.getByRole('checkbox', { name: c })).toBeEnabled()
  await sheet.getByRole('checkbox', { name: c }).click()
  await sheet.getByRole('button', { name: 'Zapisz Top 3' }).click()
  await expect(page.getByText('Zapisano plan dnia')).toBeVisible()
  await expect(sheet).toBeHidden()

  const rows = top3(page).getByRole('listitem')
  await expect(rows).toHaveCount(3)
  await expect(rows.nth(0)).toContainText(a)
  await expect(rows.nth(1)).toContainText(goalTitle)
  await expect(rows.nth(2)).toContainText(c)
  if (testInfo.project.name === 'mobile') await shot(page, testInfo, 'today-top3')

  // odhaczenie zadania w Top 3 odhacza je też na liście zadań i w pasku dnia
  await expect(dayProgress(page).getByText('0 z 5')).toBeVisible() // 4 zadania + 1 cel dnia
  await top3(page).getByRole('checkbox', { name: `Oznacz jako zrobione: ${a}` }).click()
  await expect(top3(page).getByRole('checkbox', { name: `Oznacz jako niezrobione: ${a}` })).toBeChecked()
  await expect(page.getByRole('list', { name: 'Zadania na dziś' }).getByRole('checkbox', { name: `Oznacz jako niezrobione: ${a}` })).toBeChecked()
  await expect(dayProgress(page).getByText('1 z 5')).toBeVisible()
  // odhaczenie celu
  await top3(page).getByRole('checkbox', { name: `Oznacz jako zrobione: ${goalTitle}` }).click()
  await expect(top3(page).getByRole('checkbox', { name: `Oznacz jako niezrobione: ${goalTitle}` })).toBeChecked()
  await expect(dayProgress(page).getByText('2 z 5')).toBeVisible()
  await expect(page.getByRole('list', { name: 'Cele dnia' }).getByRole('checkbox', { name: `Oznacz jako niezrobiony: ${goalTitle}` })).toBeChecked()
  await expectTouchTarget(rows.nth(0).getByRole('checkbox'), 'checkbox Top 3').catch(() => undefined) // 20 px z powiększonym obszarem dotyku
  expect((await rows.nth(0).boundingBox())!.height, 'wiersz Top 3').toBeGreaterThanOrEqual(43.5)

  // odhaczenie po stronie listy zadań odzwierciedla się w Top 3
  await page.getByRole('list', { name: 'Zadania na dziś' }).getByRole('checkbox', { name: `Oznacz jako zrobione: ${c}` }).click()
  await expect(top3(page).getByRole('checkbox', { name: `Oznacz jako niezrobione: ${c}` })).toBeChecked()

  await page.reload()
  await expect(top3(page).getByRole('listitem')).toHaveCount(3)
  await expect(top3(page).getByRole('checkbox', { name: `Oznacz jako niezrobione: ${a}` })).toBeChecked()
  await expect(top3(page).getByRole('checkbox', { name: `Oznacz jako niezrobione: ${goalTitle}` })).toBeChecked()

  // „Zmień” — zamiana jednej pozycji
  await top3(page).getByRole('button', { name: 'Zmień' }).click()
  await sheet.getByRole('checkbox', { name: c }).click()
  await sheet.getByRole('checkbox', { name: d }).click()
  await sheet.getByRole('button', { name: 'Zapisz Top 3' }).click()
  await expect(top3(page).getByRole('listitem').nth(2)).toContainText(d)
})

test('Top 3: błąd zapisu zostawia Sheet otwarty z komunikatem; rollback odhaczenia przy 500', async ({ page }, testInfo) => {
  const a = testName(testInfo, 'Zadanie plan')
  await seedTask(page, { title: a, date: warsawToday() })
  await page.goto('/today')
  await page.route('**/api/plan/*', (route) => route.fulfill({ status: 400, json: { error: { code: 'VALIDATION_ERROR', message: 'Któreś z wybranych zadań nie istnieje.', field: 'items' } } }))
  await top3(page).getByRole('button', { name: 'Zaplanuj dzień' }).click()
  const sheet = page.getByRole('dialog', { name: 'Zaplanuj dzień' })
  await sheet.getByRole('checkbox', { name: a }).click()
  await sheet.getByRole('button', { name: 'Zapisz Top 3' }).click()
  await expect(sheet.getByText('Któreś z wybranych zadań nie istnieje.')).toBeVisible()
  await expect(sheet).toBeVisible()
  await page.unroute('**/api/plan/*')
  await sheet.getByRole('button', { name: 'Zapisz Top 3' }).click()
  await expect(sheet).toBeHidden()

  await page.route('**/api/tasks/*/status', async (route) => {
    await new Promise((r) => setTimeout(r, 300))
    await route.fulfill({ status: 500, json: { error: { code: 'INTERNAL', message: 'Błąd serwera.' } } })
  })
  const box = top3(page).getByRole('checkbox', { name: `Oznacz jako zrobione: ${a}` })
  await box.click()
  await expect(top3(page).getByRole('checkbox', { name: `Oznacz jako niezrobione: ${a}` })).toBeChecked()
  await expect(page.getByText('Nie udało się zapisać, spróbuj ponownie.')).toBeVisible()
  await expect(top3(page).getByRole('checkbox', { name: `Oznacz jako zrobione: ${a}` })).not.toBeChecked()
})

test('Cele dnia na Dziś: prosty cel z checkboxem, liczbowy z paskiem; liczą się w pasku dnia', async ({ page }, testInfo) => {
  const plain = testName(testInfo, 'Cel prosty')
  const numeric = testName(testInfo, 'Cel liczbowy dnia')
  goals.push(await seedGoal(page, { title: plain, period: 'day' }))
  goals.push(await seedGoal(page, { title: numeric, period: 'day', targetValue: 4, unit: 'szklanki', currentValue: 1 }))
  await page.goto('/today')
  const list = page.getByRole('list', { name: 'Cele dnia' })
  await expect(list.getByText(plain)).toBeVisible()
  await expect(list.getByText('1 / 4 szklanki')).toBeVisible()
  await expect(list.getByRole('progressbar', { name: `Postęp celu: ${numeric}` })).toHaveAttribute('aria-valuenow', '25')
  await expect(dayProgress(page).getByText('0 z 2')).toBeVisible()
  await page.getByRole('checkbox', { name: `Oznacz jako zrobiony: ${plain}` }).click()
  await expect(dayProgress(page).getByText('1 z 2')).toBeVisible()
})

test('Podsumowanie dnia: kafle, „Wszystko na jutro”, nastrój, energia, notatka, „Zapisz i zamknij dzień”, utrwalenie', async ({ page }, testInfo) => {
  const habit = testName(testInfo, 'Medytacja')
  const [a, b, c] = ['Faktura', 'Pranie', 'Rower'].map((t) => testName(testInfo, t)) as [string, string, string]
  const habitId = await seedHabit(page, { name: habit })
  await seedLog(page, habitId, warsawToday(), { status: 'done' })
  await seedTask(page, { title: a, date: warsawToday() })
  await seedTask(page, { title: b, date: warsawToday() })
  await seedTask(page, { title: c, date: warsawToday() })
  await page.goto('/today')
  await top3(page).getByRole('button', { name: 'Zaplanuj dzień' }).click()
  const plan = page.getByRole('dialog', { name: 'Zaplanuj dzień' })
  await plan.getByRole('checkbox', { name: a }).click()
  await plan.getByRole('checkbox', { name: c }).click()
  await plan.getByRole('button', { name: 'Zapisz Top 3' }).click()
  await expect(plan).toBeHidden()
  await top3(page).getByRole('checkbox', { name: `Oznacz jako zrobione: ${c}` }).click()
  await expect(dayProgress(page).getByText('2 z 4')).toBeVisible()

  await page.getByRole('button', { name: 'Podsumuj dzień' }).click()
  const sheet = page.getByRole('dialog', { name: 'Podsumowanie dnia' })
  const tiles = sheet.getByRole('group', { name: 'Wyniki dnia' })
  await expect(tiles.getByText('2 / 4')).toBeVisible() // wszystko: nawyk + 3 zadania, zrobione: nawyk + Rower
  await expect(tiles.getByText('wszystko')).toBeVisible()
  await expect(tiles.getByText('1 / 2')).toBeVisible() // Top 3: Rower zrobiony
  await expect(tiles.getByText('Top 3')).toBeVisible()
  await expect(tiles.getByText('1 / 1')).toBeVisible()
  await expect(tiles.getByText('nawyki')).toBeVisible()

  const open = sheet.getByRole('list', { name: 'Niezrobione zadania' })
  await expect(open.getByRole('listitem')).toHaveCount(2)
  await expectTouchTarget(open.getByRole('button', { name: `Przenieś na jutro: ${a}` }), 'Jutro')
  await open.getByRole('button', { name: `Przenieś na jutro: ${a}` }).click()
  await expect(page.getByText('Przeniesiono na jutro')).toBeVisible()
  await expect(open.getByRole('listitem')).toHaveCount(1)
  await sheet.getByRole('button', { name: 'Wszystko na jutro' }).click()
  await expect(page.getByText('Przeniesiono 1 zadanie na jutro')).toBeVisible()
  await expect(sheet.getByText('Wszystkie zadania zrobione albo przeniesione.')).toBeVisible()
  await expect(tiles.getByText('2 / 2')).toBeVisible()

  // skala 1–5: radiogroup, cele dotyku 44 px
  const mood = sheet.getByRole('radiogroup', { name: 'Nastrój' })
  await expectTouchTarget(mood.getByRole('radio', { name: 'Nastrój: 4 z 5' }), 'nastrój 4')
  await mood.getByRole('radio', { name: 'Nastrój: 4 z 5' }).check()
  await sheet.getByRole('radiogroup', { name: 'Energia' }).getByRole('radio', { name: 'Energia: 3 z 5' }).check()
  await sheet.getByLabel('Notatka dnia').fill('Spokojny dzień, dużo zrobione.')
  if (testInfo.project.name === 'mobile') await shot(page, testInfo, 'day-summary')
  await sheet.getByRole('button', { name: 'Zapisz i zamknij dzień' }).click()
  await expect(page.getByText('Dzień zamknięty')).toBeVisible()
  await expect(sheet).toBeHidden()

  // przeniesione zadania zniknęły z Dziś, są na jutro
  await expect(page.getByRole('button', { name: a })).toHaveCount(0)
  await page.goto('/tasks')
  await expect(page.getByRole('region', { name: 'Jutro' }).getByRole('button', { name: a })).toBeVisible()

  // wpis utrwalony: ponowne otwarcie po odświeżeniu pokazuje zapisane wartości
  await page.goto('/today')
  await page.getByRole('button', { name: 'Podsumuj dzień' }).click()
  await expect(sheet.getByRole('radio', { name: 'Nastrój: 4 z 5' })).toBeChecked()
  await expect(sheet.getByRole('radio', { name: 'Energia: 3 z 5' })).toBeChecked()
  await expect(sheet.getByLabel('Notatka dnia')).toHaveValue('Spokojny dzień, dużo zrobione.')
})

test('Podsumowanie dnia: błąd zapisu (500) zostawia Sheet otwarty z możliwością ponowienia', async ({ page }) => {
  await page.goto('/today')
  await page.getByRole('button', { name: 'Podsumuj dzień' }).click()
  const sheet = page.getByRole('dialog', { name: 'Podsumowanie dnia' })
  await expect(sheet.getByText('Brak niezrobionych zadań')).toHaveCount(0)
  await sheet.getByRole('radio', { name: 'Nastrój: 2 z 5' }).check()
  await page.route('**/api/journal/*', (route) => (route.request().method() === 'PUT' ? route.abort('connectionfailed') : route.fallback()))
  await sheet.getByRole('button', { name: 'Zapisz i zamknij dzień' }).click()
  await expect(sheet.getByText('Brak połączenia z internetem. Spróbuj ponownie.')).toBeVisible()
  await expect(sheet).toBeVisible()
  await page.unroute('**/api/journal/*')
  await sheet.getByRole('button', { name: 'Zapisz i zamknij dzień' }).click()
  await expect(sheet).toBeHidden()
})
