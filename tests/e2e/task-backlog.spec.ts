import { expect, loginWithPassword, shot, test, testName } from './fixtures'
import { warsawToday } from './helpers/date'
import { expectTouchTarget } from './helpers/locators'
import { clearTags, clearTasks, seedTag, seedTask } from './helpers/seed'

test.beforeEach(async ({ page }) => {
  await loginWithPassword(page)
  await clearTasks(page)
  await clearTags(page)
})

test.afterEach(async ({ page }) => {
  await clearTasks(page)
  await clearTags(page)
})

test('z listy bez daty na dziś: wybór dwóch, toast i „Cofnij”; zrzut', async ({ page }, testInfo) => {
  const a = testName(testInfo, 'Umyć okna')
  const b = testName(testInfo, 'Bardzo długi tytuł zadania bez daty, który nie może rozepchnąć arkusza na boki ani popsuć układu')
  const tag = await seedTag(page, testName(testInfo, 'dom'))
  await seedTask(page, { title: a, tagIds: [tag], subtasks: ['płyn', 'ściereczki'] })
  await seedTask(page, { title: b, priority: 'high' })

  await page.goto('/today')
  await page.getByRole('button', { name: 'Dodaj zadanie' }).first().click()
  const dialog = page.getByRole('dialog', { name: 'Nowe zadanie' })
  const list = dialog.getByRole('list', { name: 'Z listy bez daty' })
  await expect(list.getByRole('listitem')).toHaveCount(2)
  await expect(dialog.getByRole('searchbox')).toHaveCount(0)
  const confirm = dialog.getByRole('button', { name: /^Dodaj na dziś/ })
  await expect(confirm).toBeDisabled()
  await expectTouchTarget(list.locator('label').first(), 'wiersz listy bez daty')
  await list.getByText(a).click()
  await list.getByRole('checkbox', { name: `Wybierz: ${b}` }).check()
  expect(await dialog.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0)
  if (testInfo.project.name === 'mobile') {
    await confirm.scrollIntoViewIfNeeded()
    await shot(page, testInfo, 'task-sheet-backlog')
  }
  await dialog.getByRole('button', { name: 'Dodaj na dziś (2)' }).click()

  await expect(dialog).toBeHidden()
  await expect(page.getByText('Dodano 2 zadania na dziś')).toBeVisible()
  const today = page.getByRole('list', { name: 'Zadania na dziś' })
  await expect(today.getByRole('button', { name: a })).toBeVisible()
  await expect(today.getByRole('button', { name: b })).toBeVisible()

  await page.getByRole('button', { name: 'Cofnij' }).click()
  await expect(page.getByText(a)).toHaveCount(0)
  await expect(page.getByRole('heading', { name: 'Brak zadań na dziś' })).toBeVisible()
  await page.reload()
  await page.getByRole('button', { name: 'Dodaj zadanie' }).first().click()
  await expect(list.getByRole('listitem')).toHaveCount(2)
})

test('wybrany dzień (jutro): filtr wyszukiwania, arkusz zostaje przy wpisanym tytule', async ({ page }, testInfo) => {
  const names = ['Alfa', 'Beta', 'Gamma', 'Delta', 'Epsilon', 'Zeta', 'Żółty rower'].map((n) => testName(testInfo, n))
  for (const title of names) await seedTask(page, { title })
  const tomorrow = warsawToday(1)
  const wanted = names[6]!

  await page.goto(`/today?date=${tomorrow}`)
  await page.getByRole('button', { name: 'Dodaj zadanie' }).first().click()
  const dialog = page.getByRole('dialog', { name: 'Nowe zadanie' })
  const list = dialog.getByRole('list', { name: 'Z listy bez daty' })
  await expect(list.getByRole('listitem')).toHaveCount(7)
  await dialog.getByLabel('Tytuł').fill('szkic')
  const search = dialog.getByRole('searchbox', { name: 'Szukaj na liście bez daty' })
  await search.fill('żółty')
  await expect(list.getByRole('listitem')).toHaveCount(1)
  await list.getByRole('checkbox').check()
  await dialog.getByRole('button', { name: 'Dodaj na jutro (1)' }).click()

  await expect(dialog.getByRole('status').filter({ hasText: 'Dodano 1 zadanie na jutro' })).toBeVisible()
  await expect(dialog.getByLabel('Tytuł')).toHaveValue('szkic')
  // Zostało 6 pozycji — pole wyszukiwania znika, lista pokazuje wszystkie.
  await expect(search).toHaveCount(0)
  await expect(list.getByRole('listitem')).toHaveCount(6)
  await dialog.getByRole('button', { name: 'Zamknij' }).click()
  await expect(page.getByRole('list', { name: 'Zadania na jutro' }).getByRole('button', { name: wanted })).toBeVisible()
  await page.reload()
  await expect(page.getByRole('list', { name: 'Zadania na jutro' }).getByRole('button', { name: wanted })).toBeVisible()
})

test('widok dnia w Kalendarzu pokazuje listę; ekran Zadania i edycja — nie', async ({ page }, testInfo) => {
  const title = testName(testInfo, 'Z kalendarza')
  await seedTask(page, { title })
  await page.goto(`/calendar?view=day&date=${warsawToday()}`)
  await page.getByRole('button', { name: 'Dodaj zadanie' }).last().click()
  const dialog = page.getByRole('dialog', { name: 'Nowe zadanie' })
  await dialog.getByRole('checkbox', { name: `Wybierz: ${title}` }).check()
  await dialog.getByRole('button', { name: 'Dodaj na dziś (1)' }).click()
  await expect(dialog).toBeHidden()
  await expect(page.getByRole('button', { name: new RegExp(title) })).toBeVisible()

  await page.goto('/tasks')
  await page.getByRole('button', { name: 'Nowe zadanie', exact: true }).click()
  await expect(dialog.getByLabel('Tytuł')).toBeVisible()
  await expect(dialog.getByRole('heading', { name: 'Z listy bez daty' })).toHaveCount(0)
})
