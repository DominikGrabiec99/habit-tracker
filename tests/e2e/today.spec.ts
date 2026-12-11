import { clearActiveHabits, expectTouchTarget, MSG_OFFLINE, MSG_SAVE_FAILED, seedHabit, seedLog, warsawToday } from './habit-helpers'
import { expect, loginWithPassword, shot, test } from './fixtures'
import type { Page } from '@playwright/test'

test.beforeEach(async ({ page }) => {
  await loginWithPassword(page)
  await clearActiveHabits(page)
})

/** Główny przycisk karty tak/nie (nie „Więcej opcji: …”). */
function boolCard(page: Page, name: string) {
  return page.getByRole('button', { name: new RegExp(`^${name}(,|$)`) })
}

function dayProgress(page: Page) {
  return page.getByRole('region', { name: 'Postęp dnia' })
}

test('nawyk tak/nie: tap odhacza (seria, pasek dnia), ponowny tap cofa', async ({ page }, testInfo) => {
  const a = `Bieg ${testInfo.project.name}`
  const b = `Joga ${testInfo.project.name}`
  await seedHabit(page, { name: a })
  await seedHabit(page, { name: b })
  await page.goto('/today')
  await expect(page.getByRole('heading', { name: 'Dziś', level: 1 })).toBeVisible()
  await expect(dayProgress(page).getByText('0 z 2')).toBeVisible()

  const card = boolCard(page, a)
  await expect(card).toHaveAttribute('aria-pressed', 'false')
  await expect(page.getByRole('button', { name: a, exact: true })).toBeVisible() // seria 0 = sama nazwa

  await card.click()
  await expect(card).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByRole('button', { name: `${a}, seria 1 dzień` })).toBeVisible()
  await expect(card.getByText('Seria: 1 dzień')).toBeVisible()
  await expect(dayProgress(page).getByText('1 z 2')).toBeVisible()
  await expect(dayProgress(page).getByRole('progressbar', { name: 'Postęp dnia' })).toHaveAttribute('aria-valuenow', '1')

  // utrwalone po odświeżeniu
  await page.reload()
  await expect(boolCard(page, a)).toHaveAttribute('aria-pressed', 'true')

  await boolCard(page, a).click()
  await expect(boolCard(page, a)).toHaveAttribute('aria-pressed', 'false')
  await expect(dayProgress(page).getByText('0 z 2')).toBeVisible()
})

test('nawyk ilościowy: 2× „+250 ml” → „0,5 / 2 l”; ustawienie 2000 w arkuszu ⋯ wypełnia kartę', async ({ page }, testInfo) => {
  const name = `Woda ${testInfo.project.name}`
  await seedHabit(page, { name, type: 'quantity' })
  await page.goto('/today')
  await expect(page.getByText('0 / 2 l')).toBeVisible()

  const add = page.getByRole('button', { name: `Dodaj 250 ml: ${name}` })
  await expect(add).toHaveText('+250 ml')
  await add.click()
  await expect(page.getByText('0,25 / 2 l')).toBeVisible()
  await add.click()
  await expect(page.getByText('0,5 / 2 l')).toBeVisible()
  await expect(page.getByRole('progressbar', { name: `Postęp: ${name}` })).toHaveAttribute('aria-valuenow', '500')

  await page.getByRole('button', { name: `Więcej opcji: ${name}` }).click()
  const sheet = page.getByRole('dialog', { name })
  await expect(sheet.getByLabel('Ustaw wartość')).toHaveValue('500')
  if (testInfo.project.name === 'mobile') await shot(page, testInfo, 'today-log-sheet')
  await sheet.getByLabel('Ustaw wartość').fill('2000')
  await sheet.getByRole('button', { name: 'Zapisz' }).click()
  await expect(sheet).toBeHidden()

  await expect(page.getByText('2 / 2 l')).toBeVisible()
  await expect(page.getByRole('progressbar', { name: `Postęp: ${name}` })).toHaveCount(0) // karta zrobiona
  await expect(dayProgress(page).getByText('1 z 1')).toBeVisible()
  await page.reload()
  await expect(page.getByText('2 / 2 l')).toBeVisible()
})

test('arkusz ⋯: walidacja wartości, Stepper zmienia wartość o krok, „Wyczyść dzisiejszy wpis”', async ({ page }, testInfo) => {
  const name = `Woda ${testInfo.project.name}`
  await seedHabit(page, { name, type: 'quantity' })
  await page.goto('/today')
  await page.getByRole('button', { name: `Więcej opcji: ${name}` }).click()
  const sheet = page.getByRole('dialog', { name })

  await sheet.getByLabel('Ustaw wartość').fill('abc')
  await expect(sheet.getByText('Podaj liczbę nie mniejszą niż 0.')).toBeVisible()
  await expect(sheet.getByRole('button', { name: 'Zapisz' })).toBeDisabled()

  await sheet.getByLabel('Ustaw wartość').fill('0')
  await sheet.getByRole('button', { name: 'Zwiększ o 250' }).click()
  await expect(sheet.getByLabel('Ustaw wartość')).toHaveValue('250')
  await sheet.getByRole('button', { name: 'Zapisz' }).click()
  await expect(page.getByText('0,25 / 2 l')).toBeVisible()

  await page.getByRole('button', { name: `Więcej opcji: ${name}` }).click()
  await page.getByRole('button', { name: 'Wyczyść dzisiejszy wpis' }).click()
  await expect(page.getByText('0 / 2 l')).toBeVisible()
})

test('„Oznacz jako dzień wolny” zmniejsza mianownik paska, „Pomiń dziś” oznacza kartę', async ({ page }, testInfo) => {
  const a = `Medytacja ${testInfo.project.name}`
  const b = `Czytanie ${testInfo.project.name}`
  const c = `Spacer ${testInfo.project.name}`
  for (const n of [a, b, c]) await seedHabit(page, { name: n })
  await page.goto('/today')
  await expect(dayProgress(page).getByText('0 z 3')).toBeVisible()

  await page.getByRole('button', { name: `Więcej opcji: ${a}` }).click()
  await page.getByRole('button', { name: 'Oznacz jako dzień wolny' }).click()
  await expect(dayProgress(page).getByText('0 z 2')).toBeVisible()
  await expect(page.getByRole('button', { name: `${a}, dzień wolny` })).toBeVisible()
  await expect(page.getByText('Dzień wolny', { exact: true })).toBeVisible()

  await page.getByRole('button', { name: `Więcej opcji: ${b}` }).click()
  await page.getByRole('button', { name: 'Pomiń dziś' }).click()
  await expect(page.getByRole('button', { name: `${b}, pominięte` })).toBeVisible()
  await expect(page.getByText('Pominięte', { exact: true })).toBeVisible()
  // pominięte nadal liczy się w mianowniku (nie jest dniem wolnym)
  await expect(dayProgress(page).getByText('0 z 2')).toBeVisible()

  await boolCard(page, c).click()
  await expect(dayProgress(page).getByText('1 z 2')).toBeVisible()
  await page.reload()
  await expect(dayProgress(page).getByText('1 z 2')).toBeVisible()
  if (testInfo.project.name === 'mobile') await shot(page, testInfo, 'today-habits')
})

test('rollback: błąd 500 zapisu cofa optymistyczne odhaczenie i pokazuje toast', async ({ page }, testInfo) => {
  const name = `Rollback ${testInfo.project.name}`
  await seedHabit(page, { name })
  await page.goto('/today')
  await expect(boolCard(page, name)).toHaveAttribute('aria-pressed', 'false')

  await page.route('**/api/habits/*/logs/*', async (route) => {
    if (route.request().method() !== 'PUT') return route.continue()
    await new Promise((r) => setTimeout(r, 400))
    return route.fulfill({ status: 500, json: { error: { code: 'INTERNAL', message: 'Coś poszło nie tak.' } } })
  })
  await boolCard(page, name).click()
  await expect(boolCard(page, name)).toHaveAttribute('aria-pressed', 'true', { timeout: 300 }) // natychmiast
  await expect(boolCard(page, name)).toHaveAttribute('aria-pressed', 'false')
  await expect(page.getByText(MSG_SAVE_FAILED)).toBeVisible()
  if (testInfo.project.name === 'mobile') await shot(page, testInfo, 'today-rollback')
  await page.unroute('**/api/habits/*/logs/*')

  // po przywróceniu sieci zapis działa
  await boolCard(page, name).click()
  await expect(boolCard(page, name)).toHaveAttribute('aria-pressed', 'true')
  await page.reload()
  await expect(boolCard(page, name)).toHaveAttribute('aria-pressed', 'true')
})

test('rollback: brak sieci (route.abort) → „Brak połączenia — nie zapisano zmian.”', async ({ page }, testInfo) => {
  const name = `Offline ${testInfo.project.name}`
  await seedHabit(page, { name, type: 'quantity' })
  await page.goto('/today')
  await expect(page.getByText('0 / 2 l')).toBeVisible()

  await page.route('**/api/habits/*/logs/*', (route) => route.abort('connectionfailed'))
  await page.getByRole('button', { name: `Dodaj 250 ml: ${name}` }).click()
  await expect(page.getByText(MSG_OFFLINE)).toBeVisible()
  await expect(page.getByText('0 / 2 l')).toBeVisible() // wartość wycofana
})

test('stan pusty: brak nawyków w ogóle → „Nie masz jeszcze nawyków” i dodanie pierwszego', async ({ page }, testInfo) => {
  await page.goto('/today')
  await expect(page.getByText('Nie masz jeszcze nawyków')).toBeVisible()
  await expect(dayProgress(page)).toHaveCount(0)
  if (testInfo.project.name === 'mobile') await shot(page, testInfo, 'today-empty')

  await page.getByRole('button', { name: 'Dodaj pierwszy nawyk' }).click()
  const dialog = page.getByRole('dialog', { name: 'Nowy nawyk' })
  await dialog.getByLabel('Nazwa').fill(`Pierwszy ${testInfo.project.name}`)
  await dialog.getByRole('button', { name: 'Dodaj nawyk' }).click()
  await expect(page.getByText('Dodano nawyk')).toBeVisible()
  await expect(boolCard(page, `Pierwszy ${testInfo.project.name}`)).toBeVisible()
})

test('stan pusty (mock): nawyki są, ale nic nie jest dziś należne → „Na dziś nie masz nawyków”', async ({ page }, testInfo) => {
  await seedHabit(page, { name: `Wolny ${testInfo.project.name}` })
  await page.route('**/api/today', (route) => route.fulfill({ json: { date: warsawToday(), habits: { items: [] } } }))
  await page.goto('/today')
  await expect(page.getByText('Na dziś nie masz nawyków')).toBeVisible()
  await page.getByRole('link', { name: 'Wszystkie nawyki' }).click()
  await expect(page).toHaveURL(/\/habits/)
})

test('stan błędu: 500 z API → „Spróbuj ponownie” przywraca ekran Dziś', async ({ page }, testInfo) => {
  const name = `Błąd ${testInfo.project.name}`
  await seedHabit(page, { name })
  let fail = true
  await page.route('**/api/today', (route) => {
    if (fail) return route.fulfill({ status: 500, json: { error: { code: 'INTERNAL', message: 'Błąd.' } } })
    return route.continue()
  })
  await page.goto('/today')
  const alert = page.getByRole('alert').filter({ hasText: 'Nie udało się wczytać ekranu Dziś.' })
  await expect(alert).toBeVisible({ timeout: 15_000 })
  fail = false
  await alert.getByRole('button', { name: 'Spróbuj ponownie' }).click()
  await expect(boolCard(page, name)).toBeVisible()
  await expect(alert).toBeHidden()
})

test('stan błędu: brak sieci przy wczytaniu Dziś pokazuje błąd z „Spróbuj ponownie”', async ({ page }, testInfo) => {
  const name = `Sieć ${testInfo.project.name}`
  await seedHabit(page, { name })
  let offline = true
  await page.route('**/api/today', (route) => (offline ? route.abort('connectionfailed') : route.continue()))
  await page.goto('/today')
  const alert = page.getByRole('alert').filter({ hasText: 'Brak połączenia z internetem.' })
  await expect(alert).toBeVisible({ timeout: 15_000 })
  offline = false
  await alert.getByRole('button', { name: 'Spróbuj ponownie' }).click()
  await expect(boolCard(page, name)).toBeVisible()
})

test('cele dotyku: ⋯ na kartach, przyciski Stepper w arkuszu, przycisk „+250 ml”', async ({ page }, testInfo) => {
  const a = `Bool ${testInfo.project.name}`
  const q = `Ilość ${testInfo.project.name}`
  await seedHabit(page, { name: a })
  await seedHabit(page, { name: q, type: 'quantity' })
  await page.goto('/today')
  await expectTouchTarget(page.getByRole('button', { name: `Więcej opcji: ${a}` }), '⋯ bool')
  await expectTouchTarget(page.getByRole('button', { name: `Więcej opcji: ${q}` }), '⋯ ilościowy')
  await expectTouchTarget(page.getByRole('button', { name: `Dodaj 250 ml: ${q}` }), '+250 ml')
  await expectTouchTarget(boolCard(page, a), 'karta bool')

  await page.getByRole('button', { name: `Więcej opcji: ${q}` }).click()
  const sheet = page.getByRole('dialog', { name: q })
  await expectTouchTarget(sheet.getByRole('button', { name: 'Zwiększ o 250' }), 'Stepper +')
  await sheet.getByRole('button', { name: 'Zwiększ o 250' }).click()
  await expectTouchTarget(sheet.getByRole('button', { name: 'Zmniejsz o 250' }), 'Stepper −')
})

test('wczorajsza seria jest widoczna na karcie i dzisiejsze odhaczenie ją wydłuża', async ({ page }, testInfo) => {
  const name = `Seria ${testInfo.project.name}`
  const id = await seedHabit(page, { name })
  await seedLog(page, id, warsawToday(-1), { status: 'done' })
  await page.goto('/today')
  await expect(page.getByRole('button', { name: `${name}, seria 1 dzień` })).toBeVisible()
  await expect(page.getByRole('button', { name: `${name}, seria 1 dzień` })).toHaveAttribute('aria-pressed', 'false')
  await boolCard(page, name).click()
  await expect(page.getByRole('button', { name: `${name}, seria 2 dni` })).toHaveAttribute('aria-pressed', 'true')
})
