import { expect, loginWithPassword, test, testName } from './fixtures'
import { warsawToday } from './helpers/date'
import { clearActiveHabits, clearProjects, clearTasks, seedHabit, seedLog, seedProject, seedTask } from './helpers/seed'

const LONG = 'Bardzo_długa_nazwa_bez_spacji_nie_mieści_się_w_ekranie_0123'

const SCREENS = [
  '/today',
  '/tasks',
  '/calendar?view=day',
  '/calendar?view=week',
  '/calendar?view=month',
  '/habits',
  '/stats',
  '/projects',
  '/goals',
  '/journal',
  '/review',
  '/settings',
  '/more',
] as const

test.beforeEach(async ({ page }) => {
  await loginWithPassword(page)
  await clearActiveHabits(page)
  await clearTasks(page)
  await clearProjects(page)
})

test.afterEach(async ({ page }) => {
  await clearActiveHabits(page)
  await clearTasks(page)
  await clearProjects(page)
})

/** Elementy wystające poza prawą krawędź viewportu (diagnostyka w komunikacie błędu). */
async function overflowReport(page: import('@playwright/test').Page): Promise<string> {
  return page.evaluate(() => {
    const width = document.documentElement.clientWidth
    const doc = document.documentElement
    const offenders = [...document.body.querySelectorAll('*')]
      .filter((el) => {
        const r = el.getBoundingClientRect()
        if (!(r.width > 0 && r.right > width + 0.5)) return false
        // Elementy w wewnętrznych kontenerach przewijania (np. siatka kalendarza) nie rozszerzają strony.
        for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
          const ox = getComputedStyle(p).overflowX
          if (ox === 'auto' || ox === 'scroll' || ox === 'hidden') return false
        }
        return true
      })
      .slice(0, 8)
      .map((el) => `${el.tagName.toLowerCase()}.${String(el.getAttribute('class') ?? '').slice(0, 60)} right=${Math.round(el.getBoundingClientRect().right)}`)
    return `scrollWidth=${doc.scrollWidth} clientWidth=${width} bodyScrollWidth=${document.body.scrollWidth}\n${offenders.join('\n')}`
  })
}

for (const theme of ['light', 'dark'] as const) {
  test(`brak poziomego przewijania na głównych ekranach (${theme})`, async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'mobile', 'Tylko widok telefonu 390×844')
    test.setTimeout(120_000)
    const today = warsawToday()
    const water = await seedHabit(page, { name: testName(testInfo, 'Woda'), type: 'quantity', target: 2000, unit: 'ml', step: 250 })
    await seedLog(page, water, today, { value: 500 })
    const portions = await seedHabit(page, { name: testName(testInfo, 'Warzywa'), type: 'quantity', target: 5, unit: 'porcji', step: 1 })
    await seedLog(page, portions, today, { value: 2 })
    await seedHabit(page, { name: LONG, type: 'quantity', target: 2000, unit: 'ml', step: 250 })
    await seedHabit(page, { name: testName(testInfo, 'Czytanie') })
    await seedTask(page, { title: LONG, date: today, startTime: '10:00' })
    await seedTask(page, { title: testName(testInfo, 'Zadanie z podzadaniami i bardzo długim tytułem który zawija się do kilku linii'), date: today, subtasks: ['Jeden', 'Dwa'] })
    await seedTask(page, { title: testName(testInfo, 'Zaległe'), date: warsawToday(-2) })
    await seedTask(page, { title: testName(testInfo, 'Jutro'), date: warsawToday(1), startTime: '23:00' })
    await seedTask(page, { title: testName(testInfo, 'Zrobione'), date: today, done: true })
    await seedProject(page, LONG)

    await page.evaluate((value) => localStorage.setItem('ht-theme', value), theme)
    for (const url of SCREENS) {
      await page.goto(url)
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
      await expect(page.getByRole('status')).toHaveCount(0) // szkielety (loading) zniknęły
      await page.waitForLoadState('networkidle')
      const { scrollWidth, clientWidth } = await page.evaluate(() => ({
        scrollWidth: document.documentElement.scrollWidth,
        clientWidth: document.documentElement.clientWidth,
      }))
      const report = await overflowReport(page)
      expect(scrollWidth, `${url} (${theme})\n${report}`).toBeLessThanOrEqual(clientWidth)
      expect(report.split('\n').slice(1).filter(Boolean), `${url} (${theme}) elementy poza viewportem`).toEqual([])
    }
  })
}

/** Przewijany kontener arkusza nie jest szerszy od siebie, a pola daty/godziny/liczby nie nachodzą na siebie i da się je kliknąć. */
async function expectSheetFits(page: import('@playwright/test').Page, name: string): Promise<void> {
  const dialog = page.getByRole('dialog', { name })
  await expect(dialog).toBeVisible()
  const dims = await dialog.evaluate((el) => ({ scrollWidth: el.scrollWidth, clientWidth: el.clientWidth }))
  expect(dims.scrollWidth, `arkusz „${name}” szerszy od siebie`).toBeLessThanOrEqual(dims.clientWidth)
  const box = await dialog.boundingBox()
  expect(box).not.toBeNull()
  const fields = dialog.locator('input[type=date], input[type=time], input[type=number]')
  const count = await fields.count()
  const rects: { x: number; y: number; width: number; height: number }[] = []
  for (let i = 0; i < count; i++) {
    const field = fields.nth(i)
    if (!(await field.isVisible())) continue
    await field.scrollIntoViewIfNeeded()
    const r = await field.boundingBox()
    expect(r).not.toBeNull()
    expect(r!.x, `„${name}” pole ${i} poza lewą krawędzią`).toBeGreaterThanOrEqual(box!.x - 0.5)
    expect(r!.x + r!.width, `„${name}” pole ${i} poza prawą krawędzią`).toBeLessThanOrEqual(box!.x + box!.width + 0.5)
    for (const other of rects) {
      const overlap = r!.x < other.x + other.width - 0.5 && other.x < r!.x + r!.width - 0.5 && r!.y < other.y + other.height - 0.5 && other.y < r!.y + r!.height - 0.5
      expect(overlap, `„${name}” pola nachodzą na siebie`).toBe(false)
    }
    rects.push(r!)
    if (await field.isEnabled()) {
      await field.click()
      await expect(field, `„${name}” kliknięcie w pole ${i} nie daje fokusu`).toBeFocused()
    }
  }
}

for (const theme of ['light', 'dark'] as const) {
  test(`arkusze z formularzami mieszczą się w szerokości i pola nie nachodzą na siebie (${theme})`, async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'mobile', 'Tylko widok telefonu 390×844')
    test.setTimeout(120_000)
    await page.evaluate((value) => localStorage.setItem('ht-theme', value), theme)
    const today = warsawToday()
    const habit = await seedHabit(page, { name: testName(testInfo, 'Woda'), type: 'quantity', target: 2000, unit: 'ml', step: 250 })
    await seedTask(page, { title: testName(testInfo, 'Zadanie'), date: today, startTime: '10:00' })
    await seedProject(page, testName(testInfo, 'Projekt arkusz'))
    expect(habit).toBeGreaterThan(0)

    await page.goto('/tasks')
    await page.getByRole('button', { name: 'Nowe zadanie' }).click()
    await page.getByRole('dialog', { name: 'Nowe zadanie' }).getByRole('button', { name: 'Więcej opcji' }).click()
    await expectSheetFits(page, 'Nowe zadanie')
    await page.keyboard.press('Escape')

    await page.goto('/habits')
    await page.getByRole('button', { name: 'Nowy nawyk' }).click()
    await expectSheetFits(page, 'Nowy nawyk')
    await page.keyboard.press('Escape')

    await page.goto('/goals')
    await page.getByRole('button', { name: 'Dodaj cel' }).first().click()
    await expectSheetFits(page, 'Nowy cel')
    await page.keyboard.press('Escape')

    await page.goto('/projects')
    await page.getByRole('button', { name: 'Dodaj projekt', exact: true }).first().click()
    await expectSheetFits(page, 'Nowy projekt')
    await page.keyboard.press('Escape')

    await page.goto('/projects')
    await page.getByRole('link', { name: new RegExp(testName(testInfo, 'Projekt arkusz')) }).click()
    await page.getByRole('button', { name: 'Dodaj kamień milowy' }).click()
    await expectSheetFits(page, 'Nowy kamień milowy')
    await page.keyboard.press('Escape')

    await page.goto('/today')
    await page.getByRole('button', { name: `Więcej opcji: ${testName(testInfo, 'Woda')}` }).click()
    await expectSheetFits(page, testName(testInfo, 'Woda'))
    await page.keyboard.press('Escape')

    await page.goto('/settings')
    await expect(page.getByRole('heading', { name: 'Ustawienia', level: 1 })).toBeVisible()
  })
}
