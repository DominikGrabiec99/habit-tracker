import { expect, loginWithPassword, shot, test, testName } from './fixtures'
import { warsawToday } from './helpers/date'
import { expectTouchTarget } from './helpers/locators'
import { clearActiveHabits, seedHabit, seedLog } from './helpers/seed'

test.beforeEach(async ({ page }) => {
  await loginWithPassword(page)
  await clearActiveHabits(page)
  await page.goto('/habits')
})

test('dodanie nawyku tak/nie: walidacja pustej nazwy przy polu, potem toast i wiersz na liście', async ({ page }, testInfo) => {
  const name = testName(testInfo, 'Czytanie')
  await page.getByRole('button', { name: 'Nowy nawyk' }).click()
  const dialog = page.getByRole('dialog', { name: 'Nowy nawyk' })
  await expect(dialog).toBeVisible()
  if (testInfo.project.name === 'mobile') await shot(page, testInfo, 'habit-form')

  await dialog.getByRole('button', { name: 'Dodaj nawyk' }).click()
  await expect(dialog.getByText('Podaj nazwę nawyku.')).toBeVisible()
  await expect(dialog.getByLabel('Nazwa')).toHaveAttribute('aria-invalid', 'true')

  await dialog.getByLabel('Nazwa').fill(name)
  await dialog.getByRole('switch', { name: 'Przypomnienie' }).click()
  await expect(dialog.getByLabel('Godzina przypomnienia')).toHaveValue('20:00')
  await dialog.getByLabel('Godzina przypomnienia').fill('18:00')
  await dialog.getByRole('button', { name: 'Dodaj nawyk' }).click()

  await expect(page.getByText('Dodano nawyk')).toBeVisible()
  await expect(dialog).toBeHidden()
  await expect(page).toHaveURL(/\/today$/) // po dodaniu wracamy na Dziś
  await page.goto('/habits')
  const list = page.getByRole('region', { name: 'Twoje nawyki' })
  await expect(list.getByRole('button', { name })).toContainText('codziennie, 18:00')
})

test('dodanie nawyku ilościowego (ml, cel 2000, krok 250)', async ({ page }, testInfo) => {
  const name = testName(testInfo, 'Woda')
  await page.getByRole('button', { name: 'Nowy nawyk' }).click()
  const dialog = page.getByRole('dialog', { name: 'Nowy nawyk' })
  await dialog.getByLabel('Nazwa').fill(name)
  await dialog.getByRole('radio', { name: 'Ilościowy' }).click()

  await dialog.getByRole('button', { name: 'Dodaj nawyk' }).click()
  await expect(dialog.getByRole('alert').first()).toBeVisible()
  await expect(dialog.getByRole('textbox', { name: 'Cel' })).toHaveAttribute('aria-invalid', 'true')

  await dialog.getByRole('textbox', { name: 'Cel' }).fill('2000')
  await dialog.getByRole('textbox', { name: 'Jednostka' }).fill('ml')
  await dialog.getByRole('textbox', { name: 'Krok' }).fill('250')
  await dialog.getByRole('button', { name: 'Dodaj nawyk' }).click()
  await expect(page.getByText('Dodano nawyk')).toBeVisible()

  await page.goto('/today')
  await expect(page.getByRole('button', { name: 'Dodaj 250 ml: ' + name })).toBeVisible()
  await expect(page.getByText('0 / 2 l')).toBeVisible()
})

test('dodanie nawyku „3× w tygodniu”', async ({ page }, testInfo) => {
  const name = testName(testInfo, 'Siłownia')
  await page.getByRole('button', { name: 'Nowy nawyk' }).click()
  const dialog = page.getByRole('dialog', { name: 'Nowy nawyk' })
  await dialog.getByLabel('Nazwa').fill(name)
  await dialog.getByRole('radio', { name: 'X razy w tyg.' }).click()
  await expect(dialog.getByText('3×')).toBeVisible()
  await dialog.getByRole('button', { name: 'Dodaj nawyk' }).click()
  await expect(page.getByText('Dodano nawyk')).toBeVisible()
  await expect(page).toHaveURL(/\/today$/)
  await page.goto('/habits')
  const row = page.getByRole('region', { name: 'Twoje nawyki' }).getByRole('button', { name })
  await expect(row).toContainText('3× w tygodniu')
  await expect(row.getByLabel('0 z 3 w tym tygodniu')).toBeVisible()
})

test('wybrane dni: walidacja braku dni przy polu', async ({ page }, testInfo) => {
  await page.getByRole('button', { name: 'Nowy nawyk' }).click()
  const dialog = page.getByRole('dialog', { name: 'Nowy nawyk' })
  await dialog.getByLabel('Nazwa').fill(testName(testInfo, 'Dni'))
  await dialog.getByRole('radio', { name: 'Wybrane dni' }).click()
  const toolbar = dialog.getByRole('toolbar', { name: 'Dni tygodnia' })
  for (const day of ['Pn', 'Wt', 'Śr', 'Cz', 'Pt']) await toolbar.getByRole('button', { name: day }).click()
  await dialog.getByRole('button', { name: 'Dodaj nawyk' }).click()
  await expect(dialog.getByText('Wybierz co najmniej jeden dzień.')).toBeVisible()
  await toolbar.getByRole('button', { name: 'Pn' }).click()
  await dialog.getByRole('button', { name: 'Dodaj nawyk' }).click()
  await expect(page.getByText('Dodano nawyk')).toBeVisible()
})

test('edycja: typ jest zablokowany, zapis zmienia nazwę', async ({ page }, testInfo) => {
  const name = testName(testInfo, 'Edycja')
  await seedHabit(page, { name, type: 'quantity' })
  await page.reload()
  await page.getByRole('button', { name: `Edytuj nawyk ${name}` }).click()
  const dialog = page.getByRole('dialog', { name: 'Edytuj nawyk' })
  await expect(dialog.getByLabel('Nazwa')).toHaveValue(name)
  await expect(dialog.getByRole('radio', { name: 'Ilościowy' })).toBeDisabled()
  await expect(dialog.getByRole('radio', { name: 'Tak/nie' })).toBeDisabled()
  await expect(dialog.getByText('Typu nie można zmienić po utworzeniu nawyku.')).toBeVisible()

  await dialog.getByLabel('Nazwa').fill(`${name} 2`)
  await dialog.getByRole('button', { name: 'Zapisz zmiany' }).click()
  await expect(page.getByText('Zapisano zmiany')).toBeVisible()
  await expect(page.getByRole('region', { name: 'Twoje nawyki' }).getByRole('button', { name: new RegExp(`${name} 2`) })).toBeVisible()
})

test('archiwizacja przez AlertDialog, „Cofnij”, sekcja Zarchiwizowane i „Przywróć”', async ({ page }, testInfo) => {
  const name = testName(testInfo, 'Archiwum')
  await seedHabit(page, { name })
  await page.goto('/today')
  await expect(page.getByRole('button', { name, exact: true })).toBeVisible()
  await page.goto('/habits')

  await page.getByRole('button', { name: `Edytuj nawyk ${name}` }).click()
  const sheet = page.getByRole('dialog', { name: 'Edytuj nawyk' })
  await sheet.getByRole('button', { name: 'Archiwizuj' }).click()
  const confirm = page.getByRole('alertdialog')
  await expect(confirm.getByText(`Zarchiwizować „${name}”?`)).toBeVisible()
  await expect(confirm.getByText('Historia zostanie zachowana.', { exact: false })).toBeVisible()
  if (testInfo.project.name === 'mobile') await shot(page, testInfo, 'archive-confirm')

  // Anuluj nie archiwizuje
  await confirm.getByRole('button', { name: 'Anuluj' }).click()
  await expect(confirm).toBeHidden()
  await sheet.getByRole('button', { name: 'Archiwizuj' }).click()
  await page.getByRole('alertdialog').getByRole('button', { name: 'Archiwizuj' }).click()

  await expect(page.getByText('Zarchiwizowano', { exact: true })).toBeVisible()
  await expect(page.getByText('Nie masz jeszcze nawyków')).toBeVisible()

  // zniknął z Dziś
  await page.goto('/today')
  await expect(page.getByRole('heading', { name: 'Dziś', level: 1 })).toBeVisible()
  await expect(page.getByRole('button', { name, exact: true })).toHaveCount(0)

  // Cofnij w toaście (wracamy zaraz po archiwizacji)
  await page.goto('/habits')
  await page.getByRole('button', { name: /^Zarchiwizowane \(\d+\)$/ }).click()
  await page.getByRole('button', { name: `Przywróć nawyk ${name}` }).click()
  await expect(page.getByRole('region', { name: 'Twoje nawyki' }).getByRole('button', { name })).toBeVisible()
})

test('toast „Cofnij” przywraca zarchiwizowany nawyk', async ({ page }, testInfo) => {
  const name = testName(testInfo, 'Cofnij')
  await seedHabit(page, { name })
  await page.reload()
  await page.getByRole('button', { name: `Edytuj nawyk ${name}` }).click()
  await page.getByRole('dialog', { name: 'Edytuj nawyk' }).getByRole('button', { name: 'Archiwizuj' }).click()
  await page.getByRole('alertdialog').getByRole('button', { name: 'Archiwizuj' }).click()
  await expect(page.getByText('Zarchiwizowano', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Cofnij' }).click()
  await expect(page.getByRole('region', { name: 'Twoje nawyki' }).getByRole('button', { name })).toBeVisible()
})

test('zmiana kolejności przyciskami Przenieś w górę/dół', async ({ page }, testInfo) => {
  const a = testName(testInfo, 'Alfa')
  const b = testName(testInfo, 'Beta')
  await seedHabit(page, { name: a })
  await seedHabit(page, { name: b })
  await page.reload()
  const list = page.getByRole('region', { name: 'Twoje nawyki' })
  await page.getByRole('button', { name: 'Zmień kolejność' }).click()
  await expect(page.getByRole('button', { name: `Przenieś w górę: ${a}` })).toBeDisabled()
  await expect(page.getByRole('button', { name: `Przenieś w dół: ${b}` })).toBeDisabled()
  await expectTouchTarget(page.getByRole('button', { name: `Przenieś w dół: ${a}` }), 'Przenieś w dół')

  await page.getByRole('button', { name: `Przenieś w górę: ${b}` }).click()
  await expect(page.getByRole('button', { name: `Przenieś w górę: ${b}` })).toBeDisabled()
  await page.getByRole('button', { name: 'Gotowe' }).click()

  const names = list.getByRole('list').first().getByRole('listitem')
  await expect(names.nth(0)).toContainText(b)
  await expect(names.nth(1)).toContainText(a)
  // kolejność utrwalona
  await page.reload()
  await expect(page.getByRole('region', { name: 'Twoje nawyki' }).getByRole('list').first().getByRole('listitem').nth(0)).toContainText(b)
})

test('klik wiersza zmienia ?habit= i kartę szczegółu', async ({ page }, testInfo) => {
  const a = testName(testInfo, 'Pierwszy')
  const b = testName(testInfo, 'Drugi')
  const idA = await seedHabit(page, { name: a })
  const idB = await seedHabit(page, { name: b })
  await page.goto('/habits')
  await expect(page.getByRole('heading', { name: a, level: 2 })).toBeVisible()
  await expect(page).toHaveURL(new RegExp(`habit=${idA}`))

  await page.getByRole('region', { name: 'Twoje nawyki' }).getByRole('button', { name: new RegExp(b) }).click()
  await expect(page).toHaveURL(new RegExp(`habit=${idB}`))
  await expect(page.getByLabel(`Szczegóły: ${b}`)).toBeVisible()
  await expect(page.getByRole('button', { name: `Edytuj nawyk ${b}` })).toBeVisible()
})

test('heatmapa: 84 komórki, podsumowanie, po odhaczeniu dziś komórka zrobiona i seria 1; kropki tygodnia', async ({ page }, testInfo) => {
  const name = testName(testInfo, 'Heatmapa')
  const id = await seedHabit(page, { name })
  await page.goto(`/habits?habit=${id}`)

  const heatmap = page.getByRole('img', { name: /^Ostatnie 12 tygodni:/ })
  await expect(heatmap).toHaveAttribute('aria-label', /zrobione 0 z \d+ dni należnych/)
  await expect(heatmap.locator('> span')).toHaveCount(84)
  await expect(page.getByText('obecna seria').locator('..').getByRole('definition')).toHaveText('0 dni')
  await expect(page.getByText('realizacja').locator('..').getByRole('definition')).toHaveText('—')

  await seedLog(page, id, warsawToday(), { status: 'done' })
  await page.reload()
  await expect(heatmap).toHaveAttribute('aria-label', /zrobione 1 z \d+ dni należnych/)
  await expect(heatmap.locator('> span[title$=": zrobione"]')).toHaveCount(1)
  await expect(page.getByText('obecna seria').locator('..').getByRole('definition')).toHaveText('1 dzień')

  const dots = page.getByRole('region', { name: 'Twoje nawyki' }).getByRole('img', { name: /: zrobione/ })
  await expect(dots).toHaveAttribute('aria-label', /^pn: .*nd: /)
  if (testInfo.project.name === 'mobile') await shot(page, testInfo, 'habit-detail')
})

test('stan pusty: brak nawyków pokazuje zachętę do dodania pierwszego', async ({ page }) => {
  await expect(page.getByText('Nie masz jeszcze nawyków')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Dodaj pierwszy nawyk' })).toBeVisible()
})

test('lista nawyków: cztery wiersze (zrzut ekranu)', async ({ page }, testInfo) => {
  for (const n of ['Czytanie', 'Woda', 'Spacer']) await seedHabit(page, { name: testName(testInfo, n), type: n === 'Woda' ? 'quantity' : 'bool' })
  await seedHabit(page, { name: testName(testInfo, 'Trening'), schedule: { type: 'per_week', times: 3 } })
  await page.reload()
  await expect(page.getByRole('region', { name: 'Twoje nawyki' }).getByRole('list').first().getByRole('listitem')).toHaveCount(4)
  if (testInfo.project.name === 'mobile') await shot(page, testInfo, 'habits-list')
})

test('stan Nawyki: pusta lista (mock) i błąd API z „Spróbuj ponownie”', async ({ page, browser }, testInfo) => {
  const empty = { active: [], archived: [], week: { start: warsawToday(), end: warsawToday(), today: warsawToday() } }
  await page.route('**/api/habits', (route) => {
    if (route.request().method() === 'GET') return route.fulfill({ json: empty })
    return route.continue()
  })
  await page.goto('/habits')
  await expect(page.getByText('Nie masz jeszcze nawyków')).toBeVisible()

  // Błąd API sprawdzamy w świeżym kontekście (ta sama sesja, bez cache z IndexedDB) — inaczej odtworzona
  // pusta lista z pierwszej części przesłaniałaby ekran błędu (zależnie od momentu zapisu cache).
  const fresh = await browser.newContext({ ...testInfo.project.use, storageState: await page.context().storageState() })
  const errorPage = await fresh.newPage()
  let fail = true
  await errorPage.route('**/api/habits', (route) => {
    if (route.request().method() !== 'GET') return route.continue()
    if (fail) return route.fulfill({ status: 500, json: { error: { code: 'INTERNAL', message: 'Błąd serwera.' } } })
    return route.continue()
  })
  await errorPage.goto('/habits')
  const alert = errorPage.getByRole('alert').filter({ hasText: 'Nie udało się wczytać nawyków.' })
  await expect(alert).toBeVisible({ timeout: 15_000 })
  fail = false
  await alert.getByRole('button', { name: 'Spróbuj ponownie' }).click()
  await expect(alert).toBeHidden()
  await expect(errorPage.getByRole('heading', { name: 'Nawyki', level: 1 })).toBeVisible()
  await fresh.close()
})

test('cele dotyku w formularzu: ikony, kolory, dni, Stepper „razy w tygodniu”', async ({ page }) => {
  await page.getByRole('button', { name: 'Nowy nawyk' }).click()
  const dialog = page.getByRole('dialog', { name: 'Nowy nawyk' })
  await dialog.getByRole('radio', { name: 'Wybrane dni' }).click()

  for (const b of await dialog.getByRole('group', { name: 'Ikona nawyku' }).getByRole('button').all()) {
    await expectTouchTarget(b, 'ikona ' + (await b.getAttribute('aria-label')))
  }
  for (const b of await dialog.getByRole('group', { name: 'Kolor nawyku' }).getByRole('button').all()) {
    await expectTouchTarget(b, 'kolor ' + (await b.getAttribute('aria-label')))
  }
  await expectTouchTarget(dialog.getByLabel('Własny kolor'), 'Własny kolor')
  const days = await dialog.getByRole('toolbar', { name: 'Dni tygodnia' }).getByRole('button').all()
  expect(days).toHaveLength(7)
  for (const b of days) await expectTouchTarget(b, 'dzień ' + (await b.textContent()))

  await dialog.getByRole('radio', { name: 'X razy w tyg.' }).click()
  await expectTouchTarget(dialog.getByRole('button', { name: 'Mniej razy w tygodniu' }), 'Mniej razy')
  await expectTouchTarget(dialog.getByRole('button', { name: 'Więcej razy w tygodniu' }), 'Więcej razy')
})

test('wyłączenie przypomnienia w edycji zapisuje brak przypomnienia', async ({ page }, testInfo) => {
  const name = testName(testInfo, 'Bez alarmu')
  await seedHabit(page, { name })
  await page.reload()
  const edit = page.getByRole('button', { name: `Edytuj nawyk ${name}` })
  const dialog = page.getByRole('dialog', { name: 'Edytuj nawyk' })
  const reminder = dialog.getByRole('switch', { name: 'Przypomnienie' })
  const row = page.getByRole('region', { name: 'Twoje nawyki' }).getByRole('button', { name })

  await edit.click()
  await reminder.click()
  await dialog.getByRole('button', { name: 'Zapisz zmiany' }).click()
  await expect(dialog).toBeHidden()
  await expect(row).toContainText('codziennie, 20:00')

  await edit.click()
  await expect(reminder).toBeChecked()
  await reminder.click()
  await expect(dialog.getByLabel('Godzina przypomnienia')).toHaveCount(0)
  await dialog.getByRole('button', { name: 'Zapisz zmiany' }).click()
  await expect(dialog).toBeHidden()
  await expect(row).not.toContainText('20:00')

  await page.reload()
  await edit.click()
  await expect(reminder).not.toBeChecked()
})

test('nawyk z emoji i nowym kolorem jest widoczny na Dziś i liście', async ({ page }, testInfo) => {
  const name = testName(testInfo, 'Gitara')
  await page.getByRole('button', { name: 'Nowy nawyk' }).click()
  const dialog = page.getByRole('dialog', { name: 'Nowy nawyk' })
  await dialog.getByLabel('Nazwa').fill(name)

  await dialog.getByLabel('lub wpisz emoji').fill('🎸🎸')
  await expect(dialog.getByText('Wpisz dokładnie jedno emoji.')).toBeVisible()
  await dialog.getByLabel('lub wpisz emoji').fill('🎸')
  await expect(dialog.getByRole('button', { name: 'Emoji 🎸' })).toHaveAttribute('aria-pressed', 'true')
  await dialog.getByRole('button', { name: 'Pokaż więcej ikon' }).click()
  await expect(dialog.getByRole('button', { name: 'Rower' })).toBeVisible()
  await dialog.getByRole('button', { name: 'Indygo' }).click()
  await expect(dialog.getByRole('button', { name: 'Indygo' })).toHaveAttribute('aria-pressed', 'true')
  if (testInfo.project.name === 'mobile') {
    await dialog.getByRole('group', { name: 'Ikona nawyku' }).scrollIntoViewIfNeeded()
    await shot(page, testInfo, 'habit-form-icons')
  }
  await dialog.getByRole('button', { name: 'Dodaj nawyk' }).click()

  await expect(page).toHaveURL(/\/today$/)
  await expect(dialog).toBeHidden()
  await expect(page.getByRole('heading', { name: 'Dziś', level: 1 })).toBeVisible()
  await expect(page.getByText('🎸', { exact: true })).toBeVisible()
  await page.goto('/habits')
  await expect(page.getByRole('region', { name: 'Twoje nawyki' }).getByText('🎸', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: `Edytuj nawyk ${name}` }).click()
  const edit = page.getByRole('dialog', { name: 'Edytuj nawyk' })
  await expect(edit.getByLabel('lub wpisz emoji')).toHaveValue('🎸')
  await expect(edit.getByRole('button', { name: 'Indygo' })).toHaveAttribute('aria-pressed', 'true')
})

test('własny kolor z pickera: zaznaczony w formularzu i widoczny na karcie', async ({ page }, testInfo) => {
  const name = testName(testInfo, 'Kolorowy')
  await page.getByRole('button', { name: 'Nowy nawyk' }).click()
  const dialog = page.getByRole('dialog', { name: 'Nowy nawyk' })
  await dialog.getByLabel('Nazwa').fill(name)
  await dialog.getByLabel('Własny kolor').fill('#ffdd00')
  await expect(dialog.getByLabel('Własny kolor (wybrany #ffdd00)')).toHaveValue('#ffdd00')
  await dialog.getByRole('button', { name: 'Dodaj nawyk' }).click()
  await expect(page).toHaveURL(/\/today$/)

  await page.goto('/habits')
  const badge = page.getByRole('region', { name: 'Twoje nawyki' }).locator('span[style*="background-color"].rounded-ctl')
  await expect(badge).toHaveCSS('background-color', 'rgb(255, 221, 0)')
  await expect(badge).toHaveCSS('color', 'rgb(0, 0, 0)')
  await page.getByRole('button', { name: `Edytuj nawyk ${name}` }).click()
  await expect(page.getByRole('dialog', { name: 'Edytuj nawyk' }).getByLabel('Własny kolor (wybrany #ffdd00)')).toBeAttached()
})
