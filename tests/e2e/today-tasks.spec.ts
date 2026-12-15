import { expect, loginWithPassword, shot, test, testName } from './fixtures'
import { warsawToday } from './helpers/date'
import { MSG_OFFLINE, MSG_SAVE_FAILED, dayProgress, expectTouchTarget, listRow } from './helpers/locators'
import { clearActiveHabits, clearTags, clearTasks, seedHabit, seedTag, seedTask } from './helpers/seed'

test.beforeEach(async ({ page }) => {
  await loginWithPassword(page)
  await clearActiveHabits(page)
  await clearTasks(page)
  await clearTags(page)
})

// Baza e2e jest wspólna — sprzątamy, żeby zadania nie zaburzały pasków dnia w innych specyfikacjach.
test.afterEach(async ({ page }) => {
  await page.unrouteAll({ behavior: 'ignoreErrors' })
  await clearTasks(page)
  await clearTags(page)
})

test('szybkie dodawanie: walidacja pustego tytułu, Termin Dziś/Jutro/Bez daty, Pilne, Enter wysyła, toast', async ({ page }, testInfo) => {
  const a = testName(testInfo, 'Kupić mleko')
  const b = testName(testInfo, 'Zadzwonić do banku')
  const c = testName(testInfo, 'Oddać książki')
  await page.goto('/today')
  await expect(page.getByRole('heading', { name: 'Brak zadań na dziś' })).toBeVisible()

  await page.getByRole('button', { name: 'Dodaj zadanie' }).first().click()
  const dialog = page.getByRole('dialog', { name: 'Nowe zadanie' })
  await expect(dialog).toBeVisible()
  await expect(dialog.getByLabel('Tytuł')).toBeFocused()
  await expect(dialog.getByRole('radio', { name: 'Dziś' })).toBeChecked()
  if (testInfo.project.name === 'mobile') await shot(page, testInfo, 'task-quick-add')

  // pusty tytuł
  await dialog.getByRole('button', { name: 'Dodaj', exact: true }).click()
  await expect(dialog.getByText('Podaj tytuł zadania.')).toBeVisible()
  await expect(dialog.getByLabel('Tytuł')).toHaveAttribute('aria-invalid', 'true')

  // Dziś + Enter
  await dialog.getByLabel('Tytuł').fill(a)
  await dialog.getByLabel('Tytuł').press('Enter')
  await expect(page.getByText('Dodano zadanie')).toBeVisible()
  await expect(dialog).toBeHidden()
  await expect(page.getByRole('list', { name: 'Zadania na dziś' }).getByRole('button', { name: a })).toBeVisible()

  // Jutro + Pilne: nie ma go na Dziś, jest na /tasks w „Jutro”
  await page.getByRole('button', { name: 'Dodaj zadanie' }).first().click()
  await dialog.getByLabel('Tytuł').fill(b)
  await dialog.getByRole('radio', { name: 'Jutro' }).click()
  await dialog.getByRole('checkbox', { name: 'Pilne' }).check()
  await dialog.getByRole('button', { name: 'Dodaj', exact: true }).click()
  await expect(dialog).toBeHidden()
  await expect(page.getByRole('button', { name: b })).toHaveCount(0)

  // Bez daty
  await page.getByRole('button', { name: 'Dodaj zadanie' }).first().click()
  await dialog.getByLabel('Tytuł').fill(c)
  await dialog.getByRole('radio', { name: 'Bez daty' }).click()
  await dialog.getByRole('button', { name: 'Dodaj', exact: true }).click()
  await expect(dialog).toBeHidden()
  await expect(page.getByRole('button', { name: c })).toHaveCount(0)

  await page.goto('/tasks')
  await expect(page.getByRole('region', { name: 'Dziś' }).getByRole('button', { name: a })).toBeVisible()
  const tomorrow = page.getByRole('region', { name: 'Jutro' })
  await expect(tomorrow.getByRole('button', { name: b })).toBeVisible()
  await expect(tomorrow.getByText('Pilne')).toBeVisible()
  await expect(page.getByRole('region', { name: 'Bez daty' }).getByRole('button', { name: c })).toBeVisible()
})

test('pasek dnia: nawyk + zadanie „0 z 2” → odhaczenie zadania „1 z 2”, stan po odświeżeniu; zrzut', async ({ page }, testInfo) => {
  const habit = testName(testInfo, 'Bieg')
  const title = testName(testInfo, 'Wysłać fakturę')
  await seedHabit(page, { name: habit })
  await page.goto('/today')
  await page.getByRole('button', { name: 'Dodaj zadanie' }).first().click()
  await page.getByRole('dialog', { name: 'Nowe zadanie' }).getByLabel('Tytuł').fill(title)
  await page.getByRole('dialog', { name: 'Nowe zadanie' }).getByRole('button', { name: 'Dodaj', exact: true }).click()
  await expect(page.getByText('Dodano zadanie')).toBeVisible()
  await expect(dayProgress(page).getByText('0 z 2')).toBeVisible()

  const checkbox = page.getByRole('checkbox', { name: `Oznacz jako zrobione: ${title}` })
  await expect(checkbox).not.toBeChecked()
  await checkbox.click()
  await expect(page.getByRole('checkbox', { name: `Oznacz jako niezrobione: ${title}` })).toBeChecked()
  await expect(dayProgress(page).getByText('1 z 2')).toBeVisible()
  if (testInfo.project.name === 'mobile') await shot(page, testInfo, 'today-tasks')

  await page.reload()
  await expect(page.getByRole('checkbox', { name: `Oznacz jako niezrobione: ${title}` })).toBeChecked()
  await expect(dayProgress(page).getByText('1 z 2')).toBeVisible()

  // odznaczenie wraca do „0 z 2”
  await page.getByRole('checkbox', { name: `Oznacz jako niezrobione: ${title}` }).click()
  await expect(dayProgress(page).getByText('0 z 2')).toBeVisible()
})

test('meta wiersza: godzina, „Pilne”, liczba podzadań, ikona „Powtarzane”', async ({ page }, testInfo) => {
  const timed = testName(testInfo, 'Spotkanie')
  const urgent = testName(testInfo, 'Rachunek')
  const subs = testName(testInfo, 'Przeprowadzka')
  const subsOne = testName(testInfo, 'Zakupy')
  const rec = testName(testInfo, 'Podlać kwiaty')
  const today = warsawToday()
  await seedTask(page, { title: timed, date: today, startTime: '09:30' })
  await seedTask(page, { title: urgent, date: today, priority: 'high' })
  await seedTask(page, { title: subs, date: today, subtasks: ['Kartony', 'Taśma'] })
  await seedTask(page, { title: subsOne, date: today, subtasks: ['Chleb'] })
  await seedTask(page, { title: rec, date: today, recurrence: { type: 'daily' } })
  await page.goto('/today')

  await expect(listRow(page, timed).getByText('09:30')).toBeVisible()
  await expect(listRow(page, urgent).getByText('Pilne', { exact: true })).toBeVisible()
  await expect(listRow(page, subs).getByText('2 podzadania')).toBeVisible()
  await expect(listRow(page, subsOne).getByText('1 podzadanie')).toBeVisible()
  await expect(listRow(page, rec).getByRole('img', { name: 'Powtarzane' })).toBeVisible()
  await expect(listRow(page, timed).getByRole('img', { name: 'Powtarzane' })).toHaveCount(0)
})

test('zaległe: „Na jutro” przenosi zadanie, sekcja znika, toast', async ({ page }, testInfo) => {
  const title = testName(testInfo, 'Zaległy raport')
  await seedTask(page, { title, date: warsawToday(-1) })
  await page.goto('/today')

  await expect(page.getByRole('heading', { name: 'Zaległe', level: 3 })).toBeVisible()
  const list = page.getByRole('list', { name: 'Zaległe zadania' })
  await expect(list.getByRole('button', { name: title })).toBeVisible()
  await page.getByRole('button', { name: 'Na jutro', exact: true }).click()

  await expect(page.getByText('Przeniesiono 1 zadanie na jutro')).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Zaległe', level: 3 })).toHaveCount(0)
  await expect(page.getByRole('button', { name: title })).toHaveCount(0)

  await page.goto('/tasks')
  await expect(page.getByRole('region', { name: 'Jutro' }).getByRole('button', { name: title })).toBeVisible()
  await expect(page.getByRole('region', { name: 'Zaległe' })).toHaveCount(0)
})

test('„Przenieś niezrobione na jutro”: AlertDialog z odmianą (5 zadań → 2 zadania), Anuluj nic nie zmienia', async ({ page }, testInfo) => {
  const names = ['A', 'B', 'C', 'D', 'E'].map((n) => testName(testInfo, `Zad ${n}`))
  for (const [i, title] of names.entries()) await seedTask(page, { title, date: i === 0 ? warsawToday(-2) : warsawToday() })
  await page.goto('/today')

  const trigger = page.getByRole('button', { name: 'Przenieś niezrobione na jutro' })
  await trigger.click()
  const dialog = page.getByRole('alertdialog')
  await expect(dialog.getByRole('heading', { name: 'Przenieść 5 zadań na jutro?' })).toBeVisible()
  await dialog.getByRole('button', { name: 'Anuluj' }).click()
  await expect(dialog).toBeHidden()
  await expect(page.getByRole('button', { name: names[1]! })).toBeVisible()

  // dwa zrobione → zostają 3 (odmiana „3 zadania”)
  await page.getByRole('checkbox', { name: `Oznacz jako zrobione: ${names[1]!}` }).click()
  await page.getByRole('checkbox', { name: `Oznacz jako zrobione: ${names[2]!}` }).click()
  await trigger.click()
  await expect(dialog.getByRole('heading', { name: 'Przenieść 3 zadania na jutro?' })).toBeVisible()
  await dialog.getByRole('button', { name: 'Przenieś na jutro' }).click()
  await expect(dialog).toBeHidden()
  await expect(page.getByText('Przeniesiono 3 zadania na jutro')).toBeVisible()
  // zrobione zostają na Dziś, niezrobione znikają
  await expect(page.getByRole('button', { name: names[1]! })).toBeVisible()
  await expect(page.getByRole('button', { name: names[3]! })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Przenieś niezrobione na jutro' })).toHaveCount(0)
})

test('TaskSheet: edycja pól, nowy tag, podzadania (dodaj, odhacz, usuń), zapis, błąd pola z serwera', async ({ page }, testInfo) => {
  const title = testName(testInfo, 'Plan wyjazdu')
  const renamed = testName(testInfo, 'Plan wyjazdu zimowego')
  const tag = testName(testInfo, 'Wyjazd').slice(0, 20)
  await seedTask(page, { title, date: warsawToday() })
  await page.goto('/today')
  await page.getByRole('button', { name: title }).click()
  const sheet = page.getByRole('dialog', { name: 'Edytuj zadanie' })
  await expect(sheet.getByLabel('Tytuł')).toHaveValue(title)

  await sheet.getByLabel('Tytuł').fill(renamed)
  await sheet.getByLabel('Notatki').fill('Sprawdzić pociągi i nocleg')
  await sheet.getByLabel('Godzina').fill('09:30')
  await sheet.getByRole('radio', { name: 'Pilne' }).click()

  // nowy tag z kolorem
  await sheet.getByRole('button', { name: 'Nowy tag' }).click()
  await sheet.getByLabel('Nazwa nowego tagu').fill(tag)
  await sheet.getByRole('button', { name: 'Czerwony' }).click()
  await sheet.getByRole('button', { name: 'Dodaj tag' }).click()
  await expect(sheet.getByRole('button', { name: tag })).toHaveAttribute('aria-pressed', 'true')

  // podzadania: dodanie Enterem, odhaczenie, usunięcie
  const sub = sheet.getByLabel('Dodaj podzadanie', { exact: true })
  await sub.fill('Bilety')
  await sub.press('Enter')
  await expect(sheet.getByRole('checkbox', { name: 'Oznacz jako zrobione: Bilety' })).toBeVisible()
  await expect(sub).toHaveValue('')
  await sub.fill('Hotel')
  await sub.press('Enter')
  await expect(sheet.getByRole('checkbox', { name: 'Oznacz jako zrobione: Hotel' })).toBeVisible()
  await sheet.getByRole('checkbox', { name: 'Oznacz jako zrobione: Bilety' }).click()
  await expect(sheet.getByRole('checkbox', { name: 'Oznacz jako niezrobione: Bilety' })).toBeChecked()
  await sheet.getByRole('button', { name: 'Usuń podzadanie: Hotel' }).click()
  await expect(sheet.getByRole('checkbox', { name: 'Oznacz jako zrobione: Hotel' })).toHaveCount(0)
  if (testInfo.project.name === 'mobile') await shot(page, testInfo, 'task-sheet')

  await sheet.getByRole('button', { name: 'Zapisz zmiany' }).click()
  await expect(page.getByText('Zapisano zmiany')).toBeVisible()
  await expect(sheet).toBeHidden()

  const r = listRow(page, renamed)
  await expect(r.getByText('Pilne', { exact: true })).toBeVisible()
  await expect(r.getByText('09:30')).toBeVisible()
  await expect(r.getByText('1 podzadanie')).toBeVisible()
  await expect(r.getByText(tag, { exact: true })).toBeVisible()

  // zapis utrwalony: otwarcie po odświeżeniu
  await page.reload()
  await page.getByRole('button', { name: renamed }).click()
  const again = page.getByRole('dialog', { name: 'Edytuj zadanie' })
  await expect(again.getByLabel('Tytuł')).toHaveValue(renamed)
  await expect(again.getByLabel('Notatki')).toHaveValue('Sprawdzić pociągi i nocleg')
  await expect(again.getByLabel('Godzina')).toHaveValue('09:30')
  await expect(again.getByRole('radio', { name: 'Pilne' })).toBeChecked()
  await expect(again.getByRole('button', { name: tag })).toHaveAttribute('aria-pressed', 'true')

  // błąd pola zwrócony przez serwer jest pokazany przy polu
  await page.route('**/api/tasks/*', (route) =>
    route.request().method() === 'PUT'
      ? route.fulfill({ status: 400, json: { error: { code: 'VALIDATION_ERROR', message: 'Godzina wymaga daty.', field: 'startTime' } } })
      : route.fallback(),
  )
  await again.getByRole('button', { name: 'Zapisz zmiany' }).click()
  await expect(again.getByText('Godzina wymaga daty.')).toBeVisible()
  await expect(again.getByLabel('Godzina')).toHaveAttribute('aria-invalid', 'true')
  await expect(again).toBeVisible()
})

test('TaskSheet: ponowne otwarcie po zapisie pokazuje nowe wartości, a kolejny zapis ich nie cofa', async ({ page }, testInfo) => {
  const title = testName(testInfo, 'Zadanie do edycji')
  const renamed = testName(testInfo, 'Zadanie po edycji')
  await seedTask(page, { title, date: warsawToday(), notes: 'stare notatki' })
  await page.goto('/today')
  await page.getByRole('button', { name: title }).click()
  const sheet = page.getByRole('dialog', { name: 'Edytuj zadanie' })
  await expect(sheet.getByLabel('Tytuł')).toHaveValue(title)
  await sheet.getByLabel('Tytuł').fill(renamed)
  await sheet.getByLabel('Notatki').fill('nowe notatki')
  await sheet.getByRole('button', { name: 'Zapisz zmiany' }).click()
  await expect(page.getByText('Zapisano zmiany')).toBeVisible()
  await expect(sheet).toBeHidden()

  // ponowne otwarcie bez przeładowania strony: świeże wartości, nie z cache
  await page.getByRole('button', { name: renamed }).click()
  const again = page.getByRole('dialog', { name: 'Edytuj zadanie' })
  await expect(again.getByLabel('Tytuł')).toHaveValue(renamed)
  await expect(again.getByLabel('Notatki')).toHaveValue('nowe notatki')
  await again.getByLabel('Godzina').fill('11:15')
  await again.getByRole('button', { name: 'Zapisz zmiany' }).click()
  await expect(again).toBeHidden()

  await page.getByRole('button', { name: renamed }).click()
  const third = page.getByRole('dialog', { name: 'Edytuj zadanie' })
  await expect(third.getByLabel('Tytuł')).toHaveValue(renamed)
  await expect(third.getByLabel('Notatki')).toHaveValue('nowe notatki')
  await expect(third.getByLabel('Godzina')).toHaveValue('11:15')
})

test('TaskSheet offline: komunikat o braku połączenia z „Spróbuj ponownie”, po powrocie sieci pojawia się formularz', async ({ page, context }, testInfo) => {
  const title = testName(testInfo, 'Zadanie offline')
  await seedTask(page, { title, date: warsawToday() })
  await page.goto('/today')
  const trigger = page.getByRole('button', { name: title })
  await expect(trigger).toBeVisible()

  await context.setOffline(true)
  await trigger.click()
  const sheet = page.getByRole('dialog', { name: 'Edytuj zadanie' })
  await expect(sheet.getByText('Brak połączenia z internetem.')).toBeVisible()
  await expect(sheet.getByLabel('Tytuł')).toHaveCount(0)

  // ponowienie bez sieci nic nie zmienia
  const retry = sheet.getByRole('button', { name: 'Spróbuj ponownie' })
  await expect(retry).toBeVisible()
  await retry.click()
  await expect(sheet.getByText('Brak połączenia z internetem.')).toBeVisible()

  // po powrocie sieci zapytanie wznawia się samo; ponowienie (jeśli przycisk jeszcze jest) też działa
  await context.setOffline(false)
  if (await retry.isVisible()) await retry.click({ timeout: 1000 }).catch(() => undefined)
  await expect(sheet.getByLabel('Tytuł')).toHaveValue(title)
})

test('TaskSheet: wyczyszczenie daty blokuje godzinę i powtarzanie (nie da się zapisać godziny bez daty)', async ({ page }, testInfo) => {
  const title = testName(testInfo, 'Zadanie z godziną')
  await seedTask(page, { title, date: warsawToday(), startTime: '10:00' })
  await page.goto('/today')
  await page.getByRole('button', { name: title }).click()
  const sheet = page.getByRole('dialog', { name: 'Edytuj zadanie' })
  await expect(sheet.getByLabel('Godzina')).toHaveValue('10:00')

  await sheet.getByRole('button', { name: 'Wyczyść datę' }).click()
  await expect(sheet.getByLabel('Data')).toHaveValue('')
  await expect(sheet.getByLabel('Godzina')).toBeDisabled()
  await expect(sheet.getByLabel('Godzina')).toHaveValue('')
  await expect(sheet.getByText('Powtarzanie wymaga daty.')).toBeVisible()
  await sheet.getByRole('button', { name: 'Zapisz zmiany' }).click()
  await expect(page.getByText('Zapisano zmiany')).toBeVisible()
  // zadanie bez daty znika z Dziś
  await expect(page.getByRole('button', { name: title })).toHaveCount(0)
})

test('usuwanie zadania: AlertDialog z opisem podzadań i powtarzania, Anuluj zostawia zadanie, Usuń je kasuje', async ({ page }, testInfo) => {
  const title = testName(testInfo, 'Do usunięcia')
  await seedTask(page, { title, date: warsawToday(), subtasks: ['Krok 1'], recurrence: { type: 'daily' } })
  await page.goto('/today')
  await page.getByRole('button', { name: title }).click()
  const sheet = page.getByRole('dialog', { name: 'Edytuj zadanie' })
  await sheet.getByRole('button', { name: 'Usuń', exact: true }).click()

  const confirm = page.getByRole('alertdialog', { name: 'Usunąć zadanie?' })
  await expect(confirm.getByText('Podzadania też zostaną usunięte. Powtarzanie zostanie zakończone.')).toBeVisible()
  if (testInfo.project.name === 'mobile') await shot(page, testInfo, 'task-delete-confirm')
  await confirm.getByRole('button', { name: 'Anuluj' }).click()
  await expect(confirm).toBeHidden()
  await expect(sheet).toBeVisible()

  await sheet.getByRole('button', { name: 'Usuń', exact: true }).click()
  await confirm.getByRole('button', { name: 'Usuń' }).click()
  await expect(page.getByText('Usunięto zadanie')).toBeVisible()
  await expect(sheet).toBeHidden()
  await expect(page.getByRole('button', { name: title })).toHaveCount(0)
  await page.reload()
  await expect(page.getByRole('button', { name: title })).toHaveCount(0)
})

test('powtarzanie codzienne: odhaczenie tworzy następne wystąpienie na jutro, cofnięcie je usuwa', async ({ page }, testInfo) => {
  const title = testName(testInfo, 'Codzienne rozciąganie')
  await seedTask(page, { title, date: warsawToday(), recurrence: { type: 'daily' } })
  await page.goto('/today')

  const done = page.waitForResponse((r) => /\/api\/tasks\/\d+\/status$/.test(r.url()) && r.request().method() === 'PATCH')
  await page.getByRole('checkbox', { name: `Oznacz jako zrobione: ${title}` }).click()
  expect((await done).ok()).toBe(true)

  await page.goto('/tasks')
  const tomorrow = page.getByRole('region', { name: 'Jutro' })
  await expect(tomorrow.getByRole('button', { name: title })).toBeVisible()
  await expect(tomorrow.getByRole('img', { name: 'Powtarzane' })).toBeVisible()
  await expect(page.getByRole('region', { name: 'Dziś' })).toHaveCount(0) // dzisiejsze jest zrobione

  await page.goto('/today')
  const undo = page.waitForResponse((r) => /\/api\/tasks\/\d+\/status$/.test(r.url()) && r.request().method() === 'PATCH')
  await page.getByRole('checkbox', { name: `Oznacz jako niezrobione: ${title}` }).click()
  expect((await undo).ok()).toBe(true)

  await page.goto('/tasks')
  await expect(page.getByRole('region', { name: 'Dziś' }).getByRole('button', { name: title })).toBeVisible()
  await expect(page.getByRole('region', { name: 'Jutro' })).toHaveCount(0)
})

test('rollback: 500 na PATCH status cofa checkbox i pokazuje toast; offline (abort) → komunikat o braku połączenia', async ({ page }, testInfo) => {
  const title = testName(testInfo, 'Zadanie rollback')
  await seedTask(page, { title, date: warsawToday() })
  await page.goto('/today')
  const checkbox = listRow(page, title).getByRole('checkbox')
  await expect(checkbox).not.toBeChecked()

  await page.route('**/api/tasks/*/status', async (route) => {
    await new Promise((r) => setTimeout(r, 400))
    await route.fulfill({ status: 500, json: { error: { code: 'INTERNAL', message: 'Błąd serwera.' } } })
  })
  await checkbox.click()
  await expect(checkbox).toBeChecked() // optymistycznie
  await expect(dayProgress(page).getByText('1 z 1')).toBeVisible()
  await expect(page.getByText(MSG_SAVE_FAILED)).toBeVisible()
  await expect(checkbox).not.toBeChecked()
  await expect(dayProgress(page).getByText('0 z 1')).toBeVisible()
  await page.unroute('**/api/tasks/*/status')

  await page.route('**/api/tasks/*/status', (route) => route.abort('connectionfailed'))
  await page.getByRole('button', { name: 'Zamknij powiadomienie' }).first().click().catch(() => undefined)
  await checkbox.click()
  await expect(page.getByText(MSG_OFFLINE)).toBeVisible()
  await expect(checkbox).not.toBeChecked()
  await page.unroute('**/api/tasks/*/status')

  // po powrocie sieci odhaczenie działa i jest utrwalone
  await checkbox.click()
  await expect(checkbox).toBeChecked()
  await page.reload()
  await expect(listRow(page, title).getByRole('checkbox')).toBeChecked()
})

test('cele dotyku: checkbox, „Dodaj zadanie”, tytuł-wiersz, kosz podzadania, chipy filtra mają min. 44 px', async ({ page }, testInfo) => {
  const title = testName(testInfo, 'Dotyk')
  const tagName = testName(testInfo, 'Dom')
  const tagId = await seedTag(page, tagName, 'green')
  await seedTask(page, { title, date: warsawToday(), subtasks: ['Podzadanie dotyk'], tagIds: [tagId] })
  await page.goto('/today')

  await expectTouchTarget(page.getByRole('button', { name: 'Dodaj zadanie' }), 'Dodaj zadanie')
  await expectTouchTarget(listRow(page, title).getByRole('button', { name: title }), 'tytuł-wiersz')
  // checkbox 20 px ma powiększony obszar dotyku (after:-inset-3): klik 10 px od krawędzi nadal go przełącza
  const checkbox = listRow(page, title).getByRole('checkbox')
  // Pasek tygodnia przesuwa listę w dół — środek ekranu, żeby klik nie trafił w dolną nawigację.
  await checkbox.evaluate((el) => el.scrollIntoView({ block: 'center' }))
  const box = (await checkbox.boundingBox())!
  expect(box.width).toBeLessThan(30)
  await page.mouse.click(box.x - 10, box.y + box.height / 2)
  await expect(checkbox).toBeChecked()
  const after = (await checkbox.boundingBox())!
  await page.mouse.click(after.x + after.width + 10, after.y + after.height / 2)
  await expect(checkbox).not.toBeChecked()
  expect((await listRow(page, title).boundingBox())!.height, 'wiersz zadania').toBeGreaterThanOrEqual(43.5)

  await listRow(page, title).getByRole('button', { name: title }).click()
  const sheet = page.getByRole('dialog', { name: 'Edytuj zadanie' })
  await expectTouchTarget(sheet.getByRole('button', { name: 'Usuń podzadanie: Podzadanie dotyk' }), 'kosz podzadania')
  await sheet.getByRole('button', { name: 'Zamknij' }).click()

  await page.goto('/tasks')
  await expectTouchTarget(page.getByRole('button', { name: 'Wszystkie' }), 'chip Wszystkie')
  await expectTouchTarget(page.getByRole('group', { name: 'Filtr tagów' }).getByRole('button', { name: tagName }), 'chip tagu')
})
