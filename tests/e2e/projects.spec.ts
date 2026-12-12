import { expect, loginWithPassword, shot, test, testName } from './fixtures'
import { warsawToday } from './habit-helpers'
import { clearProjects, seedProject } from './project-helpers'
import { clearTasks } from './task-helpers'

test.beforeEach(async ({ page }) => {
  await loginWithPassword(page)
  await clearTasks(page)
  await clearProjects(page)
})

test.afterEach(async ({ page }) => {
  await page.unrouteAll({ behavior: 'ignoreErrors' })
  await clearTasks(page)
  await clearProjects(page)
})

test('Projekty: dodanie, kamień milowy, zadanie w projekcie i postęp', async ({ page }, testInfo) => {
  const name = testName(testInfo, 'Remont mieszkania')
  const milestone = testName(testInfo, 'Malowanie salonu')
  const taskTitle = testName(testInfo, 'Kupić farbę')

  await page.goto('/more')
  await page.getByRole('navigation', { name: 'Więcej' }).getByRole('link', { name: 'Projekty' }).click()
  await expect(page.getByRole('heading', { name: 'Projekty', level: 1 })).toBeVisible()
  await expect(page.getByText('Nie masz jeszcze projektów')).toBeVisible()

  // Dodanie projektu (z walidacją).
  await page.getByRole('button', { name: 'Dodaj projekt', exact: true }).first().click()
  const dialog = page.getByRole('dialog', { name: 'Nowy projekt' })
  await dialog.getByRole('button', { name: 'Dodaj projekt' }).click()
  await expect(dialog.getByText('Podaj nazwę projektu.')).toBeVisible()
  await dialog.getByLabel('Nazwa').fill(name)
  await dialog.getByLabel('Termin').fill(warsawToday(30))
  await dialog.getByRole('button', { name: 'Dodaj projekt' }).click()
  await expect(dialog).toBeHidden()
  const card = page.getByRole('list', { name: 'Projekty' }).getByRole('link', { name: new RegExp(name) })
  await expect(card).toBeVisible()
  await expect(card.getByText('Brak zadań')).toBeVisible()

  // Szczegóły projektu: pusty stan, kamień milowy.
  await card.click()
  await expect(page).toHaveURL(/\/projects\/\d+$/)
  const projectId = page.url().match(/\/projects\/(\d+)$/)?.[1] ?? ''
  await expect(page.getByRole('heading', { name, level: 1 })).toBeVisible()
  await expect(page.getByText('Brak kamieni milowych')).toBeVisible()
  await expect(page.getByText('Brak zadań w projekcie')).toBeVisible()

  await page.getByRole('button', { name: 'Dodaj kamień milowy' }).click()
  const msDialog = page.getByRole('dialog', { name: 'Nowy kamień milowy' })
  await msDialog.getByLabel('Nazwa').fill(milestone)
  await msDialog.getByLabel('Termin').fill(warsawToday(-1))
  await msDialog.getByRole('button', { name: 'Dodaj kamień milowy' }).click()
  const milestones = page.getByRole('list', { name: 'Kamienie milowe' })
  await expect(milestones.getByText(milestone)).toBeVisible()
  await expect(milestones.getByText('Po terminie')).toBeVisible()

  // Odhaczenie kamienia milowego (optimistic).
  await milestones.getByRole('checkbox', { name: new RegExp(milestone) }).click()
  await expect(milestones.getByRole('checkbox', { name: new RegExp(milestone) })).toBeChecked()
  await expect(milestones.getByText('Po terminie')).toHaveCount(0)

  // Zadanie w projekcie (projekt wybrany z góry) i postęp.
  await page.getByRole('button', { name: 'Dodaj zadanie' }).click()
  const taskDialog = page.getByRole('dialog', { name: 'Nowe zadanie' })
  await expect(taskDialog.getByLabel('Projekt')).toHaveValue(projectId)
  await taskDialog.getByLabel('Tytuł').fill(taskTitle)
  await taskDialog.getByRole('button', { name: 'Dodaj zadanie' }).click()
  await expect(taskDialog).toBeHidden()
  const tasks = page.getByRole('list', { name: 'Zadania projektu' })
  await expect(tasks.getByText(taskTitle)).toBeVisible()
  await expect(page.getByText('0 z 1 zadania')).toBeVisible()
  await expect(page.getByRole('progressbar', { name: 'Postęp projektu' })).toHaveAttribute('aria-valuenow', '0')
  if (testInfo.project.name === 'mobile') await shot(page, testInfo, 'project-detail')

  await tasks.getByRole('checkbox', { name: new RegExp(taskTitle) }).click()
  await expect(page.getByText('1 z 1 zadania')).toBeVisible()
  await expect(page.getByRole('progressbar', { name: 'Postęp projektu' })).toHaveAttribute('aria-valuenow', '100')

  // Lista pokazuje postęp po powrocie.
  await page.getByRole('link', { name: 'Wróć do projektów' }).click()
  await expect(page.getByRole('list', { name: 'Projekty' }).getByRole('link', { name: new RegExp(name) })).toContainText('100%')
  await expect(page.getByRole('list', { name: 'Projekty' }).getByRole('link', { name: new RegExp(name) })).toContainText('Kamienie: 1/1')
  if (testInfo.project.name === 'mobile') await shot(page, testInfo, 'projects')

  // Zadanie ma przypisany projekt także w formularzu edycji (otwartym ze szczegółów projektu).
  await page.goto(`/projects/${projectId}`)
  await page.getByRole('list', { name: 'Zadania projektu' }).getByRole('button', { name: new RegExp(taskTitle) }).click()
  await expect(page.getByRole('dialog', { name: 'Edytuj zadanie' }).getByLabel('Projekt')).toHaveValue(projectId)
})

test('Projekty: edycja statusu i usunięcie projektu zachowuje zadania', async ({ page }, testInfo) => {
  const name = testName(testInfo, 'Do usunięcia')
  const projectId = await seedProject(page, name)
  const taskTitle = testName(testInfo, 'Zostaje po usunięciu')
  const created = await page.request.post('/api/tasks', { headers: { Origin: 'http://localhost:5174' }, data: { title: taskTitle, projectId } })
  expect(created.status()).toBe(201)

  await page.goto(`/projects/${projectId}`)
  await page.getByRole('button', { name: 'Edytuj projekt' }).click()
  const dialog = page.getByRole('dialog', { name: 'Edytuj projekt' })
  await dialog.getByLabel('Status').selectOption('done')
  await dialog.getByRole('button', { name: 'Zapisz zmiany' }).click()
  await expect(dialog).toBeHidden()
  await expect(page.getByText('Zakończony')).toBeVisible()

  await page.getByRole('button', { name: 'Edytuj projekt' }).click()
  await page.getByRole('button', { name: 'Usuń projekt' }).click()
  await page.getByRole('alertdialog').getByRole('button', { name: 'Usuń', exact: true }).click()
  await expect(page).toHaveURL(/\/projects$/)
  await expect(page.getByText('Nie masz jeszcze projektów')).toBeVisible()

  await page.goto('/tasks')
  await expect(page.getByText(taskTitle)).toBeVisible()
})

test('Projekty: błąd wczytania z „Spróbuj ponownie” i nieistniejący projekt', async ({ page }) => {
  await page.route('**/api/projects', (route) =>
    route.request().method() === 'GET'
      ? route.fulfill({ status: 500, contentType: 'application/json', body: '{"error":{"code":"INTERNAL","message":"Błąd"}}' })
      : route.continue(),
  )
  await page.goto('/projects')
  await expect(page.getByText('Nie udało się wczytać projektów.')).toBeVisible()
  await page.unroute('**/api/projects')
  await page.getByRole('button', { name: 'Spróbuj ponownie' }).click()
  await expect(page.getByText('Nie masz jeszcze projektów')).toBeVisible()

  await page.goto('/projects/999999')
  await expect(page.getByText('Nie znaleziono projektu')).toBeVisible()
})
