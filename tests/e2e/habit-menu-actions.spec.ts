import { expect, loginWithPassword, shot, test, testName } from './fixtures'
import { clearActiveHabits, seedHabit } from './helpers/seed'

test.beforeEach(async ({ page }) => {
  await loginWithPassword(page)
  await clearActiveHabits(page)
})

async function openMenu(page: import('@playwright/test').Page, name: string) {
  await page.goto('/today')
  await page.getByRole('button', { name: `Więcej opcji: ${name}` }).click()
  const sheet = page.getByRole('dialog', { name })
  await expect(sheet.getByRole('button', { name: 'Edytuj nawyk' })).toBeVisible()
  return sheet
}

test('„⋮” na Dziś: edycja nawyku z arkusza', async ({ page }, testInfo) => {
  const name = testName(testInfo, 'Menu edycja')
  await seedHabit(page, { name })
  const sheet = await openMenu(page, name)
  await expect(sheet.getByRole('button', { name: 'Usuń nawyk' })).toBeVisible()
  if (testInfo.project.name === 'mobile') await shot(page, testInfo, 'habit-menu-actions')

  await sheet.getByRole('button', { name: 'Edytuj nawyk' }).click()
  const form = page.getByRole('dialog', { name: 'Edytuj nawyk' })
  await expect(form.getByLabel('Nazwa')).toHaveValue(name)
  await form.getByLabel('Nazwa').fill(`${name} nowa`)
  await form.getByRole('button', { name: 'Zapisz zmiany' }).click()
  await expect(page.getByText('Zapisano zmiany')).toBeVisible()
  await expect(page.getByRole('button', { name: `${name} nowa`, exact: true })).toBeVisible()
})

test('„⋮” na Dziś: usunięcie nawyku z potwierdzeniem (Anuluj nie usuwa)', async ({ page }, testInfo) => {
  const name = testName(testInfo, 'Menu usuń')
  const other = testName(testInfo, 'Zostaje')
  await seedHabit(page, { name })
  await seedHabit(page, { name: other })
  const sheet = await openMenu(page, name)
  await sheet.getByRole('button', { name: 'Usuń nawyk' }).click()

  const confirm = page.getByRole('alertdialog')
  await expect(confirm.getByText(`Usunąć nawyk „${name}”?`)).toBeVisible()
  await expect(confirm.getByText('Historia odhaczeń zostanie usunięta. Jeśli chcesz tylko przestać go śledzić, zarchiwizuj go.')).toBeVisible()
  await confirm.getByRole('button', { name: 'Anuluj' }).click()
  await expect(confirm).toBeHidden()
  await expect(page.getByRole('button', { name, exact: true })).toBeVisible()

  await page.getByRole('button', { name: `Więcej opcji: ${name}` }).click()
  await page.getByRole('dialog', { name }).getByRole('button', { name: 'Usuń nawyk' }).click()
  await page.getByRole('alertdialog').getByRole('button', { name: 'Usuń', exact: true }).click()
  await expect(page.getByText('Usunięto nawyk')).toBeVisible()
  await expect(page.getByRole('button', { name, exact: true })).toHaveCount(0)
  await expect(page.getByRole('button', { name: other, exact: true })).toBeVisible()

  const res = await page.request.get('/api/habits')
  const { active, archived } = (await res.json()) as { active: { name: string }[]; archived: { name: string }[] }
  expect([...active, ...archived].map((h) => h.name)).not.toContain(name)
})

test('„⋮” na Dziś: „Archiwizuj” z okna usuwania zachowuje historię', async ({ page }, testInfo) => {
  const name = testName(testInfo, 'Menu archiwum')
  await seedHabit(page, { name })
  const sheet = await openMenu(page, name)
  await sheet.getByRole('button', { name: 'Usuń nawyk' }).click()
  await page.getByRole('alertdialog').getByRole('button', { name: 'Archiwizuj' }).click()
  await expect(page.getByText('Zarchiwizowano', { exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name, exact: true })).toHaveCount(0)

  const { archived } = (await (await page.request.get('/api/habits')).json()) as { archived: { name: string }[] }
  expect(archived.map((h) => h.name)).toContain(name)
})

test('ekran Nawyki: „Edytuj” i „Usuń” w szczegółach nawyku', async ({ page }, testInfo) => {
  const name = testName(testInfo, 'Szczegóły')
  await seedHabit(page, { name })
  await page.goto('/habits')
  const detail = page.getByLabel(`Szczegóły: ${name}`)
  await expect(detail.getByRole('button', { name: `Edytuj nawyk ${name}` })).toBeVisible()
  await detail.getByRole('button', { name: `Usuń nawyk ${name}` }).click()
  await page.getByRole('alertdialog').getByRole('button', { name: 'Usuń', exact: true }).click()
  await expect(page.getByText('Usunięto nawyk')).toBeVisible()
  await expect(page.getByText('Nie masz jeszcze nawyków')).toBeVisible()
})
