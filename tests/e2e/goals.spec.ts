import { expect, loginWithPassword, shot, test, testName } from './fixtures'
import type { Page } from '@playwright/test'
import { warsawToday, weekStart } from './helpers/date'
import { expectTouchTarget } from './helpers/locators'
import { clearActiveHabits, deleteGoals, seedGoal, seedHabit } from './helpers/seed'

let created: number[] = []

test.beforeEach(async ({ page }) => {
  created = []
  await loginWithPassword(page)
  await clearActiveHabits(page)
})

test.afterEach(async ({ page }) => {
  await page.unrouteAll({ behavior: 'ignoreErrors' })
  await deleteGoals(page, created)
})

/** Cel utworzony przez UI trafia do sprzątania (szukamy go po tytule w bieżącym tygodniu). */
async function track(page: Page, title: string): Promise<void> {
  const res = await page.request.get(`/api/goals?period=week&start=${weekStart(warsawToday())}`)
  const found = ((await res.json()) as { items: { id: number; title: string }[] }).items.find((g) => g.title === title)
  if (found) created.push(found.id)
}

function card(page: Page, title: string) {
  return page.getByRole('listitem').filter({ hasText: title })
}

test('Cele: domyślnie Tydzień, nawigacja okresu ← →, przełączanie Miesiąc / Dzień, „Wróć do Więcej”', async ({ page }) => {
  await page.goto('/goals')
  await expect(page.getByRole('heading', { name: 'Cele', level: 1 })).toBeVisible()
  await expect(page.getByRole('radio', { name: 'Tydzień' })).toBeChecked()
  const title = page.getByRole('heading', { level: 2, name: /^Tydzień \d+ · / })
  await expect(title).toBeVisible()
  const first = await title.textContent()

  await page.getByRole('button', { name: 'Następny tydzień' }).click()
  await expect(title).not.toHaveText(first ?? '')
  await expect(page.getByRole('button', { name: 'Wróć do bieżącego' })).toBeVisible()
  await page.getByRole('button', { name: 'Wróć do bieżącego' }).click()
  await expect(title).toHaveText(first ?? '')

  await page.getByRole('radio', { name: 'Miesiąc' }).click()
  await expect(page.getByRole('heading', { level: 2, name: /^[A-ZŁŚŻ][a-ząćęłńóśźż]+ \d{4}$/ })).toBeVisible()
  await page.getByRole('radio', { name: 'Dzień', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Poprzedni dzień' })).toBeVisible()
  await expectTouchTarget(page.getByRole('button', { name: 'Następny dzień' }), 'następny dzień')

  await page.getByRole('link', { name: 'Wróć do Więcej' }).click()
  await expect(page).toHaveURL(/\/more$/)
})

test('cel tygodnia z celem liczbowym: dodanie w Sheet, ręczna zmiana Stepperem, utrwalenie, usunięcie z potwierdzeniem', async ({ page }, testInfo) => {
  const title = testName(testInfo, 'Przeczytać książkę')
  await page.goto('/goals')
  await expect(page.getByRole('heading', { name: 'Nie masz celów na ten tydzień' })).toBeVisible()

  await page.getByRole('button', { name: 'Dodaj cel' }).first().click()
  const sheet = page.getByRole('dialog', { name: 'Nowy cel' })
  await expect(sheet.getByRole('radio', { name: 'Tydzień' })).toBeChecked()

  // pusty tytuł
  await sheet.getByRole('button', { name: 'Dodaj cel', exact: true }).click()
  await expect(sheet.getByText('Podaj tytuł celu.')).toBeVisible()
  await expect(sheet.getByLabel('Tytuł')).toHaveAttribute('aria-invalid', 'true')

  await sheet.getByLabel('Tytuł').fill(title)
  await sheet.getByLabel('Cel liczbowy').fill('5')
  await sheet.getByLabel('Jednostka').fill('rozdz.')
  if (testInfo.project.name === 'mobile') await shot(page, testInfo, 'goals-form')
  await sheet.getByRole('button', { name: 'Dodaj cel', exact: true }).click()
  await expect(page.getByText('Dodano cel')).toBeVisible()
  await expect(sheet).toBeHidden()

  const item = card(page, title)
  await expect(item.getByText('0 / 5 rozdz.')).toBeVisible()
  await expect(item.getByText('0%', { exact: true })).toBeVisible()
  await expectTouchTarget(item.getByRole('button', { name: `Zwiększ postęp: ${title}` }), 'zwiększ postęp')
  await item.getByRole('button', { name: `Zwiększ postęp: ${title}` }).click()
  await item.getByRole('button', { name: `Zwiększ postęp: ${title}` }).click()
  await expect(item.getByText('2 / 5 rozdz.')).toBeVisible()
  await expect(item.getByText('40%', { exact: true })).toBeVisible()
  await expect(item.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '40')
  await item.getByRole('button', { name: `Zmniejsz postęp: ${title}` }).click()
  await expect(item.getByText('1 / 5 rozdz.')).toBeVisible()
  await item.getByRole('button', { name: `Zwiększ postęp: ${title}` }).click()
  await expect(item.getByText('2 / 5 rozdz.')).toBeVisible()
  if (testInfo.project.name === 'mobile') await shot(page, testInfo, 'goals-week')

  await page.reload()
  await expect(card(page, title).getByText('2 / 5 rozdz.')).toBeVisible()

  // edycja i usunięcie
  await card(page, title).getByRole('button', { name: title, exact: true }).click()
  const edit = page.getByRole('dialog', { name: 'Edytuj cel' })
  await expect(edit.getByLabel('Tytuł')).toHaveValue(title)
  await expect(edit.getByRole('radio', { name: 'Miesiąc' })).toBeDisabled()
  await edit.getByLabel('Cel liczbowy').fill('10')
  await edit.getByRole('button', { name: 'Zapisz zmiany' }).click()
  await expect(page.getByText('Zapisano zmiany')).toBeVisible()
  await expect(card(page, title).getByText('2 / 10 rozdz.')).toBeVisible()
  await expect(card(page, title).getByText('20%', { exact: true })).toBeVisible()

  await card(page, title).getByRole('button', { name: title, exact: true }).click()
  await edit.getByRole('button', { name: 'Usuń', exact: true }).click()
  const confirm = page.getByRole('alertdialog', { name: 'Usunąć cel?' })
  await confirm.getByRole('button', { name: 'Anuluj' }).click()
  await expect(edit).toBeVisible()
  await edit.getByRole('button', { name: 'Usuń', exact: true }).click()
  await confirm.getByRole('button', { name: 'Usuń' }).click()
  await expect(page.getByText('Usunięto cel')).toBeVisible()
  await expect(card(page, title)).toHaveCount(0)
})

test('cel nadrzędny: karta celu miesiąca, „↳ część celu”, postęp miesiąca z tygodnia, wybór celu nadrzędnego w formularzu', async ({ page }, testInfo) => {
  const month = testName(testInfo, 'Zdrowy miesiąc')
  const week = testName(testInfo, 'Tydzień ruchu')
  const monthId = await seedGoal(page, { title: month, period: 'month' })
  created.push(monthId)
  await page.goto('/goals')

  // cel miesiąca jest dostępny jako nadrzędny w formularzu celu tygodnia
  await page.getByRole('button', { name: 'Dodaj cel' }).first().click()
  const sheet = page.getByRole('dialog', { name: 'Nowy cel' })
  await sheet.getByLabel('Tytuł').fill(week)
  await sheet.getByLabel('Cel liczbowy').fill('4')
  await sheet.getByLabel('Cel nadrzędny').selectOption({ label: month })
  await sheet.getByRole('button', { name: 'Dodaj cel', exact: true }).click()
  await expect(sheet).toBeHidden()
  await track(page, week)

  const parent = page.getByRole('region', { name: /^Cel miesiąca · / })
  await expect(parent.getByText(month)).toBeVisible()
  await expect(parent.getByText('0%')).toBeVisible()
  const item = card(page, week)
  await expect(item.getByText(`↳ część celu: ${month}`)).toBeVisible()
  await item.getByRole('button', { name: `Zwiększ postęp: ${week}` }).click()
  await item.getByRole('button', { name: `Zwiększ postęp: ${week}` }).click()
  await expect(item.getByText('50%', { exact: true })).toBeVisible()
  await page.reload()
  await expect(page.getByRole('region', { name: /^Cel miesiąca · / }).getByText('50%')).toBeVisible()

  // w widoku miesiąca ten sam cel jest „obliczany z celów podrzędnych”
  await page.getByRole('radio', { name: 'Miesiąc' }).click()
  await expect(card(page, month).getByText('↳ postęp z celów podrzędnych (1)')).toBeVisible()
  await expect(card(page, month).getByText('50%', { exact: true })).toBeVisible()
  if (testInfo.project.name === 'mobile') {
    await page.getByRole('radio', { name: 'Tydzień' }).click()
    await expect(page.getByRole('region', { name: /^Cel miesiąca · / })).toBeVisible()
    await shot(page, testInfo, 'goals-week-parent')
  }
})

test('cel z nawyku: dopisek „uzupełniany z nawyku”, postęp rośnie po odhaczeniu nawyku na Dziś', async ({ page }, testInfo) => {
  const habit = testName(testInfo, 'Czytanie')
  const title = testName(testInfo, 'Czytać 3 razy')
  await seedHabit(page, { name: habit })
  await page.goto('/goals')
  await page.getByRole('button', { name: 'Dodaj cel' }).first().click()
  const sheet = page.getByRole('dialog', { name: 'Nowy cel' })
  await sheet.getByLabel('Tytuł').fill(title)
  await sheet.getByRole('radio', { name: 'Nawyk' }).click()

  // brak nawyku i celu liczbowego → błędy pól
  await sheet.getByRole('button', { name: 'Dodaj cel', exact: true }).click()
  await expect(sheet.getByText('Wybierz nawyk.')).toBeVisible()
  await expect(sheet.getByText('Podaj cel liczbowy dla postępu z nawyku.')).toBeVisible()

  await sheet.getByLabel('Nawyk', { exact: true }).selectOption({ label: habit })
  await sheet.getByLabel('Cel liczbowy').fill('3')
  await sheet.getByLabel('Jednostka').fill('razy')
  await sheet.getByRole('button', { name: 'Dodaj cel', exact: true }).click()
  await expect(sheet).toBeHidden()

  const item = card(page, title)
  await expect(item.getByText(`↳ cel liczbowy, uzupełniany z nawyku ${habit}`)).toBeVisible()
  await expect(item.getByText('0 / 3 razy')).toBeVisible()
  await expect(item.getByRole('button', { name: /Zwiększ postęp/ })).toHaveCount(0) // postęp automatyczny

  await track(page, title)

  await page.getByRole('link', { name: 'Dziś' }).click()
  await page.getByRole('button', { name: new RegExp(`^${habit}(,|$)`) }).click()
  await expect(page.getByRole('button', { name: new RegExp(`^${habit}(,|$)`) })).toHaveAttribute('aria-pressed', 'true')
  await page.getByRole('link', { name: 'Więcej' }).click()
  await page.getByRole('link', { name: 'Cele' }).click()
  await expect(card(page, title).getByText('1 / 3 razy')).toBeVisible()
  await expect(card(page, title).getByText('33%', { exact: true })).toBeVisible()
})

test('prosty cel dnia: checkbox odhacza cel (optimistic), postęp celu nadrzędnego rośnie; rollback przy błędzie', async ({ page }, testInfo) => {
  const week = testName(testInfo, 'Tydzień porządków')
  const day = testName(testInfo, 'Umyć okna')
  const weekId = await seedGoal(page, { title: week })
  const dayId = await seedGoal(page, { title: day, period: 'day', parentId: weekId })
  created.push(dayId, weekId)
  await page.goto('/goals')
  await page.getByRole('radio', { name: 'Dzień', exact: true }).click()

  const checkbox = page.getByRole('checkbox', { name: `Oznacz jako zrobiony: ${day}` })
  await page.route('**/api/goals/*/status', async (route) => {
    await new Promise((r) => setTimeout(r, 300))
    await route.fulfill({ status: 500, json: { error: { code: 'INTERNAL', message: 'Błąd serwera.' } } })
  })
  await checkbox.click()
  await expect(page.getByRole('checkbox', { name: `Oznacz jako niezrobiony: ${day}` })).toBeChecked() // optymistycznie
  await expect(page.getByText('Nie udało się zapisać, spróbuj ponownie.')).toBeVisible()
  await expect(checkbox).not.toBeChecked()
  await page.unroute('**/api/goals/*/status')

  await checkbox.click()
  await expect(page.getByRole('checkbox', { name: `Oznacz jako niezrobiony: ${day}` })).toBeChecked()
  await expect(card(page, day).getByText('100%', { exact: true })).toBeVisible()
  await page.getByRole('radio', { name: 'Tydzień' }).click()
  await expect(card(page, week).getByText('100%', { exact: true })).toBeVisible()
})

test('cele: błąd wczytania pokazuje „Spróbuj ponownie”, a po ponowieniu lista się pojawia', async ({ page }, testInfo) => {
  const title = testName(testInfo, 'Cel po błędzie')
  created.push(await seedGoal(page, { title }))
  await page.route('**/api/goals?*', (route) => route.fulfill({ status: 500, json: { error: { code: 'INTERNAL', message: 'Błąd serwera.' } } }))
  await page.goto('/goals')
  await expect(page.getByRole('alert').getByText('Nie udało się wczytać celów.')).toBeVisible({ timeout: 15_000 })
  await page.unroute('**/api/goals?*')
  await page.getByRole('button', { name: 'Spróbuj ponownie' }).click()
  await expect(card(page, title)).toBeVisible()
})

test('cele: stan offline (brak sieci) → „Brak połączenia z internetem.”, a „Spróbuj ponownie” po powrocie sieci wczytuje listę', async ({ page, context }, testInfo) => {
  const title = testName(testInfo, 'Cel offline')
  created.push(await seedGoal(page, { title }))
  let offline = true
  await page.route('**/api/goals?*', (route) => (offline ? route.abort('internetdisconnected') : route.fallback()))
  await page.goto('/goals')
  const alert = page.getByRole('alert').filter({ hasText: 'Brak połączenia z internetem.' })
  await expect(alert).toBeVisible({ timeout: 15_000 })
  // Ponowienie bez sieci: przycisk pokazuje stan ponawiania, a błąd zostaje.
  await alert.getByRole('button', { name: 'Spróbuj ponownie' }).click()
  await expect(alert).toBeVisible()
  offline = false
  // Zapytanie ponawia się też samo (retry TanStack Query) — jeśli przycisk zdążył zniknąć, lista i tak się wczyta.
  await alert.getByRole('button', { name: 'Spróbuj ponownie' }).click({ timeout: 3_000 }).catch(() => undefined)
  await expect(card(page, title)).toBeVisible()
  await expect(alert).toBeHidden()

  // Utrata sieci po wczytaniu: zmiana okresu pokazuje błąd offline; po powrocie sieci wstrzymane zapytanie
  // wznawia się samo (bez klikania), więc błąd znika i ekran wraca do stanu z danymi.
  await context.setOffline(true)
  await page.getByRole('button', { name: 'Następny tydzień' }).click()
  await expect(page.getByRole('alert').filter({ hasText: 'Brak połączenia z internetem.' })).toBeVisible({ timeout: 15_000 })
  await context.setOffline(false)
  await expect(page.getByRole('alert').filter({ hasText: 'Brak połączenia z internetem.' })).toBeHidden({ timeout: 15_000 })
  await expect(page.getByRole('button', { name: 'Wróć do bieżącego' })).toBeVisible()
})

test('zadanie podpięte do celu: pole „Cel” w formularzu zadania, postęp z zadań', async ({ page }, testInfo) => {
  const goal = testName(testInfo, 'Cel z zadań')
  const task = testName(testInfo, 'Zadanie celu')
  created.push(await seedGoal(page, { title: goal, source: 'tasks' }))
  await page.goto('/today')
  await page.getByRole('button', { name: 'Dodaj zadanie' }).first().click()
  const quick = page.getByRole('dialog', { name: 'Nowe zadanie' })
  await quick.getByLabel('Tytuł').fill(task)
  await quick.getByRole('button', { name: 'Dodaj', exact: true }).click()
  await expect(quick).toBeHidden()

  await page.getByRole('button', { name: task }).click()
  const sheet = page.getByRole('dialog', { name: 'Edytuj zadanie' })
  const select = sheet.getByLabel('Cel', { exact: true })
  const value = await select.locator('option', { hasText: goal }).getAttribute('value')
  await select.selectOption(value ?? '')
  await sheet.getByRole('button', { name: 'Zapisz zmiany' }).click()
  await expect(sheet).toBeHidden()

  await page.goto('/goals')
  await expect(card(page, goal).getByText('0 z 1 zadań')).toBeVisible()
  await page.goto('/today')
  await page.getByRole('checkbox', { name: `Oznacz jako zrobione: ${task}` }).click()
  await expect(page.getByRole('checkbox', { name: `Oznacz jako niezrobione: ${task}` })).toBeChecked()
  await page.goto('/goals')
  await expect(card(page, goal).getByText('1 z 1 zadań')).toBeVisible()
  await expect(card(page, goal).getByText('100%', { exact: true })).toBeVisible()
  // sprzątanie zadania
  const tasks = await page.request.get('/api/tasks')
  const id = ((await tasks.json()) as { items: { id: number; title: string }[] }).items.find((t) => t.title === task)?.id
  if (id) await page.request.delete(`/api/tasks/${id}`, { headers: { Origin: 'http://localhost:5174' } })
  const done = await page.request.get('/api/tasks/done')
  const doneId = ((await done.json()) as { items: { id: number; title: string }[] }).items.find((t) => t.title === task)?.id
  if (doneId) await page.request.delete(`/api/tasks/${doneId}`, { headers: { Origin: 'http://localhost:5174' } })
})
