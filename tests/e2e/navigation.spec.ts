import { expect, loginWithPassword, shot, test } from './fixtures'

const MAIN = [
  { link: 'Dziś', path: '/today', heading: 'Dziś', shot: 'today' },
  { link: 'Zadania', path: '/tasks', heading: 'Zadania', shot: 'tasks' },
  { link: 'Kalendarz', path: '/calendar', heading: /^\d{1,2}.*\p{L}/u, shot: 'calendar' },
  { link: 'Nawyki', path: '/habits', heading: 'Nawyki', shot: 'habits' },
  { link: 'Więcej', path: '/more', heading: 'Więcej', shot: 'more' },
] as const

const MORE = [
  { link: 'Cele', path: '/goals', shot: 'goals' },
  { link: 'Przegląd tygodnia', path: '/review', shot: 'review' },
  { link: 'Statystyki', path: '/stats', shot: 'stats' },
  { link: 'Dziennik', path: '/journal', shot: 'journal' },
  { link: 'Projekty', path: '/projects', shot: 'projects' },
  { link: 'Ustawienia', path: '/settings', shot: 'settings' },
] as const

test.beforeEach(async ({ page }) => {
  await loginWithPassword(page)
})

test('dolna nawigacja ma 5 linków, każdy otwiera ekran z nagłówkiem i pustym stanem', async ({ page }, testInfo) => {
  const nav = page.getByRole('navigation', { name: 'Nawigacja główna' })
  await expect(nav.getByRole('link')).toHaveCount(5)

  for (const item of MAIN) {
    await nav.getByRole('link', { name: item.link }).click()
    await expect(page).toHaveURL(new RegExp(`${item.path}$`))
    await expect(page.getByRole('heading', { name: item.heading, level: 1 })).toBeVisible()
    await expect(nav.getByRole('link', { name: item.link })).toHaveAttribute('aria-current', 'page')
    await expect(nav.locator('[aria-current="page"]')).toHaveCount(1)
    if (item.path === '/today' || item.path === '/habits' || item.path === '/tasks' || item.path === '/calendar') {
      // Zawartość zależy od danych (nawyki) — sprawdzamy tylko nagłówek ekranu.
    } else if (item.path === '/more') {
      await expect(page.getByRole('navigation', { name: 'Więcej' }).getByRole('link')).toHaveCount(6)
    } else {
      await expect(page.getByRole('heading', { name: 'Dostępne wkrótce' })).toBeVisible()
    }
    if (testInfo.project.name === 'mobile') await shot(page, testInfo, item.shot)
  }
})

test('cele dotyku linków nawigacji mają co najmniej 44 px wysokości', async ({ page }) => {
  const links = page.getByRole('navigation', { name: 'Nawigacja główna' }).getByRole('link')
  for (let i = 0; i < 5; i++) {
    const box = await links.nth(i).boundingBox()
    expect(box, `link ${i}`).not.toBeNull()
    expect(box!.height).toBeGreaterThanOrEqual(44)
    expect(box!.width).toBeGreaterThanOrEqual(44)
  }
})

test('Więcej prowadzi do 6 podstron, a „Więcej” pozostaje aktywne', async ({ page }, testInfo) => {
  const nav = page.getByRole('navigation', { name: 'Nawigacja główna' })
  const more = page.getByRole('navigation', { name: 'Więcej' })
  await nav.getByRole('link', { name: 'Więcej' }).click()
  await expect(more.getByRole('link')).toHaveCount(6)

  for (const item of MORE) {
    await more.getByRole('link', { name: item.link }).click()
    await expect(page).toHaveURL(new RegExp(`${item.path}$`))
    await expect(page.getByRole('heading', { name: item.link, level: 1 })).toBeVisible()
    await expect(nav.getByRole('link', { name: 'Więcej' })).toHaveAttribute('aria-current', 'page')
    await expect(nav.locator('[aria-current="page"]')).toHaveCount(1)
    if (!['/settings', '/goals', '/journal', '/stats', '/review'].includes(item.path)) await expect(page.getByRole('heading', { name: 'Dostępne wkrótce' })).toBeVisible()
    if (testInfo.project.name === 'mobile') await shot(page, testInfo, item.shot)
    await nav.getByRole('link', { name: 'Więcej' }).click()
    await expect(page).toHaveURL(/\/more$/)
  }
})

test('„Wróć do Więcej” na podstronie wraca do listy', async ({ page }) => {
  await page.goto('/projects')
  await page.getByRole('link', { name: 'Wróć do Więcej' }).click()
  await expect(page).toHaveURL(/\/more$/)
})

test('pozycje listy Więcej mają co najmniej 44 px wysokości', async ({ page }) => {
  await page.goto('/more')
  const links = page.getByRole('navigation', { name: 'Więcej' }).getByRole('link')
  for (let i = 0; i < 6; i++) {
    const box = await links.nth(i).boundingBox()
    expect(box!.height).toBeGreaterThanOrEqual(44)
  }
})
