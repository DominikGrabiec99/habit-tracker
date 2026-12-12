// Motyw: preferencja w localStorage, klasa `dark` na <html>, meta `theme-color`.
// Ta sama logika (w skrócie) jest w skrypcie inline w index.html — uruchamia się przed pierwszym renderem.

export type ThemePreference = 'light' | 'dark' | 'system'
export const THEME_STORAGE_KEY = 'ht-theme'
export const THEME_COLORS = { light: '#F6F5F1', dark: '#121413' } as const
export const THEME_LABELS: Record<ThemePreference, string> = { light: 'Jasny', dark: 'Ciemny', system: 'Systemowy' }

export function isThemePreference(value: unknown): value is ThemePreference {
  return value === 'light' || value === 'dark' || value === 'system'
}

/** Zapisana preferencja; brak, błąd dostępu do localStorage albo nieznana wartość → „systemowy”. */
export function readThemePreference(): ThemePreference {
  try {
    const stored = localStorage.getItem(THEME_STORAGE_KEY)
    return isThemePreference(stored) ? stored : 'system'
  } catch {
    return 'system'
  }
}

export function resolveTheme(preference: ThemePreference, systemDark: boolean): 'light' | 'dark' {
  if (preference === 'system') return systemDark ? 'dark' : 'light'
  return preference
}

function systemPrefersDark(): boolean {
  return typeof matchMedia === 'function' && matchMedia('(prefers-color-scheme: dark)').matches
}

/** Ustawia klasę `dark` i `theme-color` zgodnie z preferencją. */
export function applyTheme(preference: ThemePreference): 'light' | 'dark' {
  const theme = resolveTheme(preference, systemPrefersDark())
  document.documentElement.classList.toggle('dark', theme === 'dark')
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', THEME_COLORS[theme])
  return theme
}

/** Zapisuje preferencję (best effort — bez localStorage motyw działa do końca sesji) i stosuje ją. */
export function saveThemePreference(preference: ThemePreference): void {
  try {
    localStorage.setItem(THEME_STORAGE_KEY, preference)
  } catch {
    // Tryb prywatny / zablokowany localStorage: zmiana działa tylko do przeładowania.
  }
  applyTheme(preference)
}

/** Przy motywie „systemowym” reaguje na zmianę ustawienia systemu. Zwraca funkcję odpinającą. */
export function watchSystemTheme(): () => void {
  if (typeof matchMedia !== 'function') return () => undefined
  const query = matchMedia('(prefers-color-scheme: dark)')
  const onChange = () => {
    if (readThemePreference() === 'system') applyTheme('system')
  }
  query.addEventListener('change', onChange)
  return () => query.removeEventListener('change', onChange)
}
