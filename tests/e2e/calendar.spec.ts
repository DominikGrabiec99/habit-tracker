import type { Locator, Page } from '@playwright/test'
import { clearActiveHabits, expectTouchTarget, seedHabit, warsawToday } from './habit-helpers'
import { expect, loginWithPassword, shot, test, testName } from './fixtures'
import { clearTags, clearTasks, seedTag, seedTask } from './task-helpers'

const ORIGIN = { Origin: 'http://localhost:5174' }

/** Poniedziałek bieżącego tygodnia (Europe/Warsaw) + offset dni. */
function weekDay(offset: number): string {
  const today = warsawToday()
  const [y, m, d] = today.split('-').map(Number)
  const dow = (new Date(Date.UTC(y!, m! - 1, d!)).getUTCDay() + 6) % 7
  return warsawToday(offset - dow)
}

test.beforeEach(async ({ page }) => {
  await loginWithPassword(page)
  await clearTasks(page)
  await clearTags(page)
})

test.afterEach(async ({ page }) => {
  await page.unrouteAll({ behavior: 'ignoreErrors' })
  await clearTasks(page)
  await clearTags(page)
})

const grid = (page: Page) => page.getByTestId('time-grid')
const blocks = (page: Page) => page.getByTestId('calendar-block')
const column = (page: Page, day: string) => page.locator(`[data-testid="calendar-column"][data-day="${day}"]`)

async function scrollGridTop(page: Page) {
  await grid(page).evaluate((el) => (el.scrollTop = 0))
}

async function box(locator: Locator) {
  const b = await locator.boundingBox()
  expect(b).not.toBeNull()
  return b!
}

test('tydzień: bloki z godziną, nakładanie, „Bez godziny”, kontrolki 44 px; zrzut', async ({ page }, testInfo) => {
  const t = (n: string) => testName(testInfo, n)
  const tagId = await seedTag(page, t('Praca'), 'blue')
  await seedTask(page, { title: t('Spotkanie'), date: weekDay(1), startTime: '09:00', tagIds: [tagId] })
  await page.request.put('/api/tasks/' + (await firstTaskId(page, t('Spotkanie'))), {
    headers: ORIGIN,
    data: { title: t('Spotkanie'), date: weekDay(1), startTime: '09:00', durationMin: 60, tagIds: [tagId] },
  })
  await seedTask(page, { title: t('Zakupy'), date: weekDay(1), startTime: '09:30' })
  await seedTask(page, { title: t('Telefon'), date: weekDay(2), startTime: '14:00', done: true })
  await seedTask(page, { title: t('Sprzątanie'), date: weekDay(3) })
  await page.goto('/calendar')

  await expect(page.getByRole('heading', { level: 1 })).toHaveText(/^\d{1,2}(–\d{1,2})? \p{L}+( – \d{1,2} \p{L}+)?$|^\d{1,2} \p{L}+ – \d{1,2} \p{L}+$/u)
  await expect(page.getByRole('radiogroup', { name: 'Widok kalendarza' }).getByRole('radio', { name: 'Tydzień' })).toBeChecked()
  await expect(page.locator('[data-testid="calendar-column"]')).toHaveCount(7)
  await expect(blocks(page)).toHaveCount(3)
  await expect(page.getByTestId('untimed-row').getByRole('button', { name: new RegExp(t('Sprzątanie')) })).toBeVisible()
  await expect(page.getByTestId('untimed-row')).toContainText('Bez godziny:')

  await scrollGridTop(page)
  const meeting = page.getByRole('button', { name: new RegExp(`^${t('Spotkanie')}, 09:00–10:00`) })
  const shopping = page.getByRole('button', { name: new RegExp(`^${t('Zakupy')}, 09:30–10:00`) })
  const phone = page.getByRole('button', { name: new RegExp(`^${t('Telefon')}, 14:00–14:30, zrobione`) })
  const [m, s, ph, col] = [await box(meeting), await box(shopping), await box(phone), await box(column(page, weekDay(1)))]
  expect(m.height).toBeCloseTo(56, 0) // 60 min
  expect(ph.height).toBeCloseTo(28, 0) // domyślnie 30 min
  expect(s.y - m.y).toBeCloseTo(28, 0) // 09:30 = 30 min niżej
  expect(m.width).toBeLessThan(col.width * 0.6) // nakładające się dzielą szerokość
  expect(s.width).toBeLessThan(col.width * 0.6)
  expect(s.x).toBeGreaterThan(m.x)
  await expect(phone).toHaveCSS('text-decoration-line', 'line-through')

  for (const name of ['Poprzedni tydzień', 'Następny tydzień', 'Dziś', 'Dodaj zadanie']) {
    await expectTouchTarget(page.getByRole('button', { name, exact: true }), name)
  }
  if (testInfo.project.name === 'mobile') await shot(page, testInfo, 'calendar-week')
})

async function firstTaskId(page: Page, title: string): Promise<number> {
  const res = await page.request.get('/api/tasks')
  const items = ((await res.json()) as { items: { id: number; title: string }[] }).items
  const found = items.find((i) => i.title === title)
  expect(found).toBeTruthy()
  return found!.id
}

test('przełączanie widoków i nawigacja ←/→/Dziś (stan w adresie)', async ({ page }) => {
  await page.goto('/calendar')
  const title = page.getByRole('heading', { level: 1 })
  const week0 = await title.textContent()

  await page.getByRole('button', { name: 'Następny tydzień' }).click()
  await expect(title).not.toHaveText(week0 ?? '')
  await expect(page).toHaveURL(/date=\d{4}-\d{2}-\d{2}/)
  await page.getByRole('button', { name: 'Poprzedni tydzień' }).click()
  await expect(title).toHaveText(week0 ?? '')

  const views = page.getByRole('radiogroup', { name: 'Widok kalendarza' })
  await views.getByRole('radio', { name: 'Dzień', exact: true }).click()
  await expect(page).toHaveURL(/view=day/)
  await expect(page.locator('[data-testid="calendar-column"]')).toHaveCount(1)
  const day0 = await title.textContent()
  await page.getByRole('button', { name: 'Następny dzień' }).click()
  await expect(title).not.toHaveText(day0 ?? '')
  await page.getByRole('button', { name: 'Dziś' }).click()
  await expect(title).toHaveText(day0 ?? '')

  await views.getByRole('radio', { name: 'Miesiąc' }).click()
  await expect(page).toHaveURL(/view=month/)
  await expect(page.getByTestId('month-grid').locator('button')).toHaveCount(42)
  await expect(title).toHaveText(/^\p{Lu}\p{L}+ \d{4}$/u)
  await page.getByRole('button', { name: 'Następny miesiąc' }).click()
  await expect(page).toHaveURL(/date=\d{4}-\d{2}-01/)
  await page.getByRole('button', { name: 'Poprzedni miesiąc' }).click()
  await page.getByRole('button', { name: 'Dziś' }).click()

  await views.getByRole('radio', { name: 'Tydzień' }).click()
  await expect(title).toHaveText(week0 ?? '')
  // odświeżenie zachowuje widok
  await page.reload()
  await expect(views.getByRole('radio', { name: 'Tydzień' })).toBeChecked()
})

test('tap w blok otwiera TaskSheet z zadaniem', async ({ page }, testInfo) => {
  const title = testName(testInfo, 'Wizyta')
  await seedTask(page, { title, date: weekDay(2), startTime: '10:00' })
  await page.goto('/calendar')
  await scrollGridTop(page)
  await page.getByRole('button', { name: new RegExp(`^${title}, 10:00`) }).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByLabel('Tytuł')).toHaveValue(title)
  await expect(dialog.getByLabel('Godzina')).toHaveValue('10:00')
})

test('tap w puste miejsce: szybkie dodanie z datą i godziną zaokrągloną do 30 min', async ({ page }, testInfo) => {
  const title = testName(testInfo, 'Nowe z kalendarza')
  await page.goto('/calendar')
  await scrollGridTop(page)
  const col = column(page, weekDay(3))
  // 09:15 -> 09:00 (y liczone od 06:00, 56 px na godzinę)
  await col.click({ position: { x: 4, y: Math.round(3.25 * 56) } })
  const dialog = page.getByRole('dialog', { name: 'Nowe zadanie' })
  await expect(dialog.getByText('09:00')).toBeVisible()
  await dialog.getByLabel('Tytuł').fill(title)
  await dialog.getByRole('button', { name: 'Dodaj', exact: true }).click()
  await expect(page.getByText('Dodano zadanie')).toBeVisible()
  await expect(page.getByRole('button', { name: new RegExp(`^${title}, 09:00–09:30`) })).toBeVisible()
  const id = await firstTaskId(page, title)
  const detail = await page.request.get(`/api/tasks/${id}`)
  expect(((await detail.json()) as { task: { date: string; startTime: string } }).task).toMatchObject({ date: weekDay(3), startTime: '09:00' })
})

test('„Dodaj zadanie” w nagłówku (alternatywa dla klikania w siatkę) i pusty stan', async ({ page }, testInfo) => {
  await page.goto('/calendar')
  await expect(page.getByText('Brak zadań w tym tygodniu.')).toBeVisible()
  await page.getByRole('button', { name: 'Dodaj zadanie' }).click()
  const dialog = page.getByRole('dialog', { name: 'Nowe zadanie' })
  await dialog.getByLabel('Tytuł').fill(testName(testInfo, 'Z nagłówka'))
  await dialog.getByRole('button', { name: 'Dodaj', exact: true }).click()
  await expect(page.getByTestId('untimed-row').getByRole('button', { name: new RegExp(testName(testInfo, 'Z nagłówka')) })).toBeVisible()
})

async function dragBlock(page: Page, block: Locator, targetColumn: Locator, dyPx: number) {
  const b = await box(block)
  const target = await box(targetColumn)
  const from = { x: b.x + b.width / 2, y: b.y + b.height / 2 }
  await page.mouse.move(from.x, from.y)
  await page.mouse.down()
  await page.mouse.move(from.x + 3, from.y + 3)
  await page.mouse.move(target.x + target.width / 2, from.y + dyPx / 2, { steps: 5 })
  await page.mouse.move(target.x + target.width / 2, from.y + dyPx, { steps: 5 })
  await page.mouse.up()
}

test('przeciągnięcie bloku na inny dzień i godzinę (krok 15 min), utrwalenie po odświeżeniu', async ({ page }, testInfo) => {
  const title = testName(testInfo, 'Przeciągane')
  const id = await seedTask(page, { title, date: weekDay(1), startTime: '09:00' })
  await page.request.put(`/api/tasks/${id}`, { headers: ORIGIN, data: { title, date: weekDay(1), startTime: '09:00', durationMin: 60 } })
  await page.goto('/calendar')
  await scrollGridTop(page)
  const block = page.getByRole('button', { name: new RegExp(`^${title}, 09:00–10:00`) })
  // 2 godziny w dół (112 px) + 3 px (zaokrąglenie do 15 min w dół) i kolumna czwartkowa
  await dragBlock(page, block, column(page, weekDay(3)), 112 + 3)
  await expect(page.getByText('Przeniesiono zadanie')).toBeVisible()
  await expect(column(page, weekDay(3)).getByRole('button', { name: new RegExp(`^${title}, 11:00–12:00`) })).toBeVisible()
  expect(await taskSchedule(page, id)).toEqual({ date: weekDay(3), startTime: '11:00', durationMin: 60 })

  await page.reload()
  await scrollGridTop(page)
  await expect(column(page, weekDay(3)).getByRole('button', { name: new RegExp(`^${title}, 11:00–12:00`) })).toBeVisible()
  await expect(column(page, weekDay(1)).getByRole('button')).toHaveCount(0)
})

test('przeciągnięcie: błąd 500 cofa zmianę i pokazuje toast', async ({ page }, testInfo) => {
  const title = testName(testInfo, 'Wycofane')
  const id = await seedTask(page, { title, date: weekDay(1), startTime: '09:00' })
  await page.route('**/api/tasks/*/schedule', (route) =>
    route.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ error: { code: 'INTERNAL', message: 'Błąd' } }) }),
  )
  await page.goto('/calendar')
  await scrollGridTop(page)
  const block = page.getByRole('button', { name: new RegExp(`^${title}, 09:00–09:30`) })
  await dragBlock(page, block, column(page, weekDay(4)), 56)
  await expect(page.getByText('Nie udało się zapisać, spróbuj ponownie.')).toBeVisible()
  await expect(column(page, weekDay(1)).getByRole('button', { name: new RegExp(`^${title}, 09:00–09:30`) })).toBeVisible()
  expect(await taskSchedule(page, id)).toMatchObject({ date: weekDay(1), startTime: '09:00' })
})

async function taskSchedule(page: Page, id: number) {
  const res = await page.request.get(`/api/tasks/${id}`)
  const { task } = (await res.json()) as { task: { date: string; startTime: string; durationMin: number | null } }
  return { date: task.date, startTime: task.startTime, durationMin: task.durationMin }
}

test('widok miesiąca: kropki i „+N”, tap w dzień przechodzi do widoku dnia; zrzuty miesiąca i dnia', async ({ page }, testInfo) => {
  const t = (n: string) => testName(testInfo, n)
  await clearActiveHabits(page)
  await seedHabit(page, { name: t('Czytanie') })
  const day = warsawToday(1) // jutro: nawyki mają start_date = dzień utworzenia
  for (let i = 1; i <= 5; i++) await seedTask(page, { title: t(`Zadanie ${i}`), date: day, startTime: i <= 2 ? `1${i}:00` : null })
  await page.goto('/calendar?view=month')
  const cell = page.locator(`[data-testid="month-grid"] [data-day="${day}"]`)
  await expect(cell).toHaveAccessibleName(/5 zadań/)
  await expect(cell.locator('span[aria-hidden] > span.bg-primary')).toHaveCount(3)
  await expect(cell).toContainText('+2')
  if (testInfo.project.name === 'mobile') await shot(page, testInfo, 'calendar-month')

  await cell.click()
  await expect(page).toHaveURL(new RegExp(`view=day&date=${day}|date=${day}&view=day`))
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(/^\p{L}+, \d{1,2} \p{L}+$/u)
  await expect(blocks(page)).toHaveCount(2)
  await expect(page.getByTestId('untimed-row').getByRole('button')).toHaveCount(3)
  await expect(page.getByRole('heading', { name: 'Nawyki tego dnia' })).toBeVisible()
  await expect(page.getByText(t('Czytanie'))).toBeVisible()
  if (testInfo.project.name === 'mobile') await shot(page, testInfo, 'calendar-day')
  await clearActiveHabits(page)
})

test('błąd ładowania: komunikat i „Spróbuj ponownie”', async ({ page }) => {
  let fail = true
  await page.route('**/api/calendar?*', (route) => (fail ? route.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ error: { code: 'INTERNAL', message: 'x' } }) }) : route.continue()))
  await page.goto('/calendar')
  await expect(page.getByText('Nie udało się wczytać kalendarza.')).toBeVisible()
  fail = false
  await page.getByRole('button', { name: 'Spróbuj ponownie' }).click()
  await expect(page.getByTestId('time-grid')).toBeVisible()
})

test('Ustawienia: utwórz, skopiuj i wymień link .ics; plik z poprawnym Content-Type; zrzut', async ({ page, context }, testInfo) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  await seedTask(page, { title: testName(testInfo, 'W kalendarzu telefonu'), date: weekDay(2), startTime: '08:30' })
  await page.goto('/settings')
  const section = page.getByRole('region', { name: 'Kalendarz w telefonie' })
  const create = section.getByRole('button', { name: 'Utwórz link' })
  const input = section.getByLabel('Link do kalendarza')
  await expect(create.or(input)).toBeVisible()
  if (await create.isVisible()) await create.click()
  await expect(input).toHaveValue(/\/api\/calendar\.ics\?token=[\w-]{43}$/)
  const first = await input.inputValue()
  await expect(section.getByText('Jak dodać kalendarz')).toBeVisible()
  if (testInfo.project.name === 'mobile') await shot(page, testInfo, 'settings-ics')

  await section.getByRole('button', { name: 'Kopiuj link' }).click()
  await expect(page.getByText('Skopiowano link')).toBeVisible()
  expect(await page.evaluate(() => (globalThis as unknown as { navigator: { clipboard: { readText(): Promise<string> } } }).navigator.clipboard.readText())).toBe(first)

  // pobranie pliku bez sesji (jak kalendarz w telefonie)
  const anon = await page.context().browser()!.newContext()
  const feed = await anon.request.get(first)
  expect(feed.status()).toBe(200)
  expect(feed.headers()['content-type']).toBe('text/calendar; charset=utf-8')
  const text = await feed.text()
  expect(text).toContain('BEGIN:VCALENDAR')
  expect(text).toContain(`SUMMARY:${testName(testInfo, 'W kalendarzu telefonu')}`)
  expect(text).toContain('DTSTART;TZID=Europe/Warsaw:')

  // wymiana linku: anulowanie nic nie zmienia, potwierdzenie unieważnia stary
  await section.getByRole('button', { name: 'Wygeneruj nowy link' }).click()
  const dialog = page.getByRole('alertdialog')
  await dialog.getByRole('button', { name: 'Anuluj' }).click()
  await expect(input).toHaveValue(first)
  await section.getByRole('button', { name: 'Wygeneruj nowy link' }).click()
  await page.getByRole('alertdialog').getByRole('button', { name: 'Wygeneruj nowy' }).click()
  await expect(page.getByText('Wygenerowano nowy link')).toBeVisible()
  await expect(input).not.toHaveValue(first)
  const second = await input.inputValue()
  expect((await anon.request.get(first)).status()).toBe(404)
  expect((await anon.request.get(second)).status()).toBe(200)
  expect((await anon.request.get(second.replace(/token=.*/, 'token=zly'))).status()).toBe(404)
  await anon.close()
})
