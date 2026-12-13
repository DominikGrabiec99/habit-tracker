import { E2E_PASSWORD, expect, loginWithPassword, shot, test, testName } from './fixtures'
import { warsawToday } from './helpers/date'
import { expectTouchTarget } from './helpers/locators'
import { clearTags, clearTasks, seedTag, seedTask } from './helpers/seed'

test.beforeEach(async ({ page }) => {
  await loginWithPassword(page)
  await clearTasks(page)
  await clearTags(page)
})

// Baza e2e jest wspólna — sprzątamy, żeby zadania nie zaburzały pasków dnia w innych specyfikacjach.
test.afterEach(async ({ page }) => {
  await page.unrouteAll({ behavior: 'ignoreErrors' })
  await clearTasks(page)
  await clearTags(page)
})

test('pusty stan: „Nie masz zadań” z przyciskiem dodawania; zrzut', async ({ page }, testInfo) => {
  await page.goto('/tasks')
  await expect(page.getByRole('heading', { name: 'Zadania', level: 1 })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Nie masz zadań' })).toBeVisible()
  if (testInfo.project.name === 'mobile') await shot(page, testInfo, 'tasks-empty')

  await page.getByRole('button', { name: 'Dodaj zadanie' }).click()
  const dialog = page.getByRole('dialog', { name: 'Nowe zadanie' })
  await dialog.getByLabel('Tytuł').fill(testName(testInfo, 'Pierwsze zadanie'))
  await dialog.getByRole('button', { name: 'Dodaj', exact: true }).click()
  await expect(page.getByText('Dodano zadanie')).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Nie masz zadań' })).toHaveCount(0)
  await expect(page.getByRole('region', { name: 'Dziś' }).getByRole('button', { name: testName(testInfo, 'Pierwsze zadanie') })).toBeVisible()
})

test('lista: sekcje Zaległe / Dziś / Jutro / Później / Bez daty, pozycja „Zadania” aktywna w nawigacji; zrzut', async ({ page }, testInfo) => {
  const t = (n: string) => testName(testInfo, n)
  await seedTask(page, { title: t('Stare'), date: warsawToday(-3) })
  await seedTask(page, { title: t('Teraz'), date: warsawToday() })
  await seedTask(page, { title: t('Jutrzejsze'), date: warsawToday(1) })
  await seedTask(page, { title: t('Odległe'), date: warsawToday(6) })
  await seedTask(page, { title: t('Kiedyś'), date: null })
  await page.goto('/today')
  const nav = page.getByRole('navigation', { name: 'Nawigacja główna' })
  await nav.getByRole('link', { name: 'Zadania' }).click()
  await expect(page).toHaveURL(/\/tasks$/)
  await expect(nav.getByRole('link', { name: 'Zadania' })).toHaveAttribute('aria-current', 'page')
  await expect(nav.locator('[aria-current="page"]')).toHaveCount(1)

  const sections: [string, string][] = [
    ['Zaległe', 'Stare'],
    ['Dziś', 'Teraz'],
    ['Jutro', 'Jutrzejsze'],
    ['Później', 'Odległe'],
    ['Bez daty', 'Kiedyś'],
  ]
  for (const [section, title] of sections) {
    const region = page.getByRole('region', { name: section })
    await expect(region.getByRole('button', { name: t(title) })).toBeVisible()
    await expect(region.getByRole('listitem')).toHaveCount(1)
  }
  // kolejność sekcji
  const headings = await page.getByRole('heading', { level: 2 }).allTextContents()
  expect(headings.slice(0, 5)).toEqual(['Zaległe', 'Dziś', 'Jutro', 'Później', 'Bez daty'])
  // zaległe i późniejsze pokazują datę
  await expect(page.getByRole('region', { name: 'Później' }).getByText(/^\p{L}{2,3}, \d{1,2} \p{L}+/u)).toBeVisible()
  if (testInfo.project.name === 'mobile') await shot(page, testInfo, 'tasks-list')
})

test('filtr tagów: chipy „Wszystkie” + tagi, „Brak zadań z tagiem …” i „Pokaż wszystkie”', async ({ page }, testInfo) => {
  const home = testName(testInfo, 'Dom')
  const work = testName(testInfo, 'Praca')
  const homeId = await seedTag(page, home, 'green')
  await seedTag(page, work, 'red')
  const withTag = testName(testInfo, 'Zmywarka')
  const without = testName(testInfo, 'Raport')
  await seedTask(page, { title: withTag, date: warsawToday(), tagIds: [homeId] })
  await seedTask(page, { title: without, date: warsawToday() })
  await page.goto('/tasks')

  const filter = page.getByRole('group', { name: 'Filtr tagów' })
  await expect(filter.getByRole('button', { name: 'Wszystkie' })).toHaveAttribute('aria-pressed', 'true')
  await filter.getByRole('button', { name: home }).click()
  await expect(filter.getByRole('button', { name: home })).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByRole('button', { name: withTag })).toBeVisible()
  await expect(page.getByRole('button', { name: without })).toHaveCount(0)

  await filter.getByRole('button', { name: work }).click()
  await expect(page.getByRole('heading', { name: `Brak zadań z tagiem ${work}` })).toBeVisible()
  await page.getByRole('button', { name: 'Pokaż wszystkie' }).click()
  await expect(filter.getByRole('button', { name: 'Wszystkie' })).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByRole('button', { name: withTag })).toBeVisible()
  await expect(page.getByRole('button', { name: without })).toBeVisible()
})

test('zrobione: „Pokaż zrobione” ładuje 30, „Pokaż więcej” dociąga resztę; filtr tagu zawęża zrobione', async ({ page }, testInfo) => {
  test.setTimeout(120_000)
  const tagName = testName(testInfo, 'Archiwum')
  const tagId = await seedTag(page, tagName, 'purple')
  const prefix = testName(testInfo, 'Zrobione')
  for (let i = 1; i <= 32; i++) {
    await seedTask(page, { title: `${prefix} ${String(i).padStart(2, '0')}`, date: warsawToday(), done: true, tagIds: i <= 3 ? [tagId] : [] })
  }
  await page.goto('/tasks')
  await expect(page.getByRole('heading', { name: 'Nie masz zadań' })).toBeVisible().catch(() => undefined)

  await page.getByRole('button', { name: 'Pokaż zrobione' }).click()
  const list = page.getByRole('list', { name: 'Zrobione zadania' })
  await expect(list.getByRole('listitem')).toHaveCount(30)
  await page.getByRole('button', { name: 'Pokaż więcej' }).click()
  await expect(list.getByRole('listitem')).toHaveCount(32)
  await expect(page.getByRole('button', { name: 'Pokaż więcej' })).toHaveCount(0)
  await expect(list.getByRole('checkbox', { name: /^Oznacz jako niezrobione:/ }).first()).toBeChecked()

  await page.getByRole('group', { name: 'Filtr tagów' }).getByRole('button', { name: tagName }).click()
  await expect(list.getByRole('listitem')).toHaveCount(3)
})

test('odhaczenie na liście: wiersz znika, toast „Zrobione” z „Cofnij” przywraca zadanie', async ({ page }, testInfo) => {
  const title = testName(testInfo, 'Do odhaczenia')
  await seedTask(page, { title, date: warsawToday() })
  await seedTask(page, { title: testName(testInfo, 'Zostaje'), date: warsawToday() })
  await page.goto('/tasks')

  await page.getByRole('checkbox', { name: `Oznacz jako zrobione: ${title}` }).click()
  await expect(page.getByText('Zrobione', { exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: title })).toHaveCount(0)
  // Przycisk zamknięcia toasta ma cel dotyku min. 44 px.
  await expectTouchTarget(page.getByRole('button', { name: 'Zamknij powiadomienie' }).first(), 'zamknięcie toasta')

  await page.getByRole('button', { name: 'Cofnij' }).click()
  await expect(page.getByRole('region', { name: 'Dziś' }).getByRole('button', { name: title })).toBeVisible()
  await expect(page.getByRole('checkbox', { name: `Oznacz jako zrobione: ${title}` })).not.toBeChecked()
})

test('„Więcej opcji” w szybkim dodawaniu otwiera pełny formularz z wpisanym tytułem i terminem', async ({ page }, testInfo) => {
  const title = testName(testInfo, 'Zadanie z opcjami')
  await page.goto('/tasks')
  await page.getByRole('button', { name: 'Nowe zadanie' }).click()
  const quick = page.getByRole('dialog', { name: 'Nowe zadanie' })
  await quick.getByLabel('Tytuł').fill(title)
  await quick.getByRole('radio', { name: 'Jutro' }).click()
  await quick.getByRole('checkbox', { name: 'Pilne' }).check()
  await quick.getByRole('button', { name: 'Więcej opcji' }).click()

  const full = page.getByRole('dialog', { name: 'Nowe zadanie' })
  await expect(full.getByLabel('Notatki')).toBeVisible()
  await expect(full.getByLabel('Tytuł')).toHaveValue(title)
  await expect(full.getByLabel('Data')).toHaveValue(warsawToday(1))
  await expect(full.getByRole('radio', { name: 'Pilne' })).toBeChecked()
  await expect(full.getByText('Podzadania dodasz po zapisaniu.')).toBeVisible()

  await full.getByLabel('Notatki').fill('Szczegóły')
  await full.getByRole('button', { name: 'Dodaj zadanie' }).click()
  await expect(page.getByText('Dodano zadanie')).toBeVisible()
  await expect(page.getByRole('region', { name: 'Jutro' }).getByRole('button', { name: title })).toBeVisible()
})

test('stan błędu: 500 na liście → „Nie udało się wczytać zadań.” → „Spróbuj ponownie” wczytuje dane', async ({ page }, testInfo) => {
  const title = testName(testInfo, 'Po błędzie')
  await seedTask(page, { title, date: warsawToday() })
  await page.route('**/api/tasks', (route) =>
    route.fulfill({ status: 500, json: { error: { code: 'INTERNAL', message: 'Błąd serwera.' } } }),
  )
  await page.goto('/tasks')
  await expect(page.getByText('Nie udało się wczytać zadań.')).toBeVisible({ timeout: 20_000 })
  if (testInfo.project.name === 'mobile') await shot(page, testInfo, 'tasks-error')

  await page.unroute('**/api/tasks')
  await page.getByRole('button', { name: 'Spróbuj ponownie' }).click()
  await expect(page.getByRole('button', { name: title })).toBeVisible()
  await expect(page.getByText('Nie udało się wczytać zadań.')).toHaveCount(0)
})

test('brak sieci na liście zadań: komunikat o braku połączenia z „Spróbuj ponownie”', async ({ page }) => {
  await page.route('**/api/tasks', (route) => route.abort('connectionfailed'))
  await page.goto('/tasks')
  await expect(page.getByText('Brak połączenia z internetem.')).toBeVisible({ timeout: 20_000 })
  await expect(page.getByRole('button', { name: 'Spróbuj ponownie' })).toBeVisible()
})

test('arkusz zadania offline: „Spróbuj ponownie” pokazuje „Ponawianie…”, bez tytułu z cache pod nagłówkiem; po powrocie sieci formularz się wczytuje', async ({ page, context }, testInfo) => {
  const title = testName(testInfo, 'Arkusz offline')
  await seedTask(page, { title, date: warsawToday() })
  await page.goto('/tasks')
  const row = page.getByRole('button', { name: title })
  await expect(row).toBeVisible()

  // Pierwsze otwarcie online (wypełnia cache szczegółu), zamknięcie, potem offline.
  await row.click()
  const sheet = page.getByRole('dialog', { name: 'Edytuj zadanie' })
  await expect(sheet.getByLabel('Tytuł')).toHaveValue(title)
  await sheet.getByRole('button', { name: 'Zamknij' }).click()
  await expect(sheet).toBeHidden()

  await context.setOffline(true)
  await row.click()
  const offline = sheet.getByRole('alert').filter({ hasText: 'Brak połączenia z internetem.' })
  await expect(offline).toBeVisible({ timeout: 15_000 })
  // Tytuł z cache nie wisi pod nagłówkiem (mógłby być nieaktualny).
  await expect(sheet.getByText(title, { exact: true })).toHaveCount(0)
  await offline.getByRole('button', { name: 'Spróbuj ponownie' }).click()
  await expect(offline.getByRole('button', { name: 'Ponawianie…' })).toBeVisible()
  await expect(offline.getByRole('button', { name: 'Spróbuj ponownie' })).toBeVisible()

  // Po powrocie sieci wstrzymane zapytanie wznawia się samo — formularz wczytuje się bez klikania.
  await context.setOffline(false)
  await expect(sheet.getByLabel('Tytuł')).toHaveValue(title, { timeout: 15_000 })
})

test('wygasła sesja: /tasks bez ciasteczka sesji przekierowuje na logowanie, po zalogowaniu wraca na /tasks', async ({ page, context }) => {
  await page.goto('/tasks')
  await expect(page.getByRole('heading', { name: 'Zadania', level: 1 })).toBeVisible()
  await context.clearCookies()
  await page.goto('/tasks')
  await expect(page).toHaveURL(/\/login\?redirect=%2Ftasks$/)
  await page.getByLabel('Hasło', { exact: true }).fill(E2E_PASSWORD)
  await page.getByRole('button', { name: 'Zaloguj się' }).click()
  await expect(page).toHaveURL(/\/tasks$/)
})

test('nawigacja: „Cele” w „Więcej” prowadzi do /goals, „Więcej” pozostaje aktywne, „Zadania” w „Więcej” nie ma', async ({ page }) => {
  const nav = page.getByRole('navigation', { name: 'Nawigacja główna' })
  const more = page.getByRole('navigation', { name: 'Więcej' })
  await nav.getByRole('link', { name: 'Więcej' }).click()
  await expect(more.getByRole('link').first()).toHaveText(/Cele/)
  await expect(more.getByRole('link', { name: 'Zadania' })).toHaveCount(0)
  await more.getByRole('link', { name: 'Cele' }).click()
  await expect(page).toHaveURL(/\/goals$/)
  await expect(nav.getByRole('link', { name: 'Więcej' })).toHaveAttribute('aria-current', 'page')
  await expect(nav.getByRole('link', { name: 'Zadania' })).not.toHaveAttribute('aria-current', 'page')
})

test('cele dotyku na /tasks: „Nowe zadanie”, wiersz, chipy filtra', async ({ page }, testInfo) => {
  const tagName = testName(testInfo, 'Dotyk')
  const tagId = await seedTag(page, tagName, 'teal')
  const title = testName(testInfo, 'Wiersz dotyk')
  await seedTask(page, { title, date: warsawToday(), tagIds: [tagId] })
  await page.goto('/tasks')
  await expectTouchTarget(page.getByRole('button', { name: 'Nowe zadanie' }), 'Nowe zadanie')
  await expectTouchTarget(page.getByRole('button', { name: title }), 'tytuł-wiersz')
  await expectTouchTarget(page.getByRole('button', { name: 'Wszystkie' }), 'chip Wszystkie')
  await expectTouchTarget(page.getByRole('button', { name: 'Pokaż zrobione' }), 'Pokaż zrobione')
})
