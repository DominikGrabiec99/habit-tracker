/** Uruchamia `git <args>` i zwraca stdout (przycięty); rzuca, gdy git jest niedostępny. Wstrzykiwane, żeby moduł był czysty. */
export type GitRunner = (args: string[]) => string

/**
 * Wersja builda (`__APP_VERSION__`, `buster` cache'u TanStack Query w IndexedDB):
 * 1. `APP_VERSION` ze środowiska (CI może ustawić sam),
 * 2. skrócony hash commita (`git rev-parse --short HEAD`) — ten sam commit = ta sama wersja, więc cache
 *    użytkownika nie jest czyszczony bez zmiany kodu; przy niezacommitowanych zmianach dodajemy znacznik czasu,
 *    żeby lokalny build różnił się od commita,
 * 3. bez gita (np. paczka bez `.git`) — znacznik czasu.
 */
export function resolveAppVersion(env: Record<string, string | undefined>, run: GitRunner, now: number = Date.now()): string {
  const fromEnv = env['APP_VERSION']?.trim()
  if (fromEnv) return fromEnv
  try {
    const hash = run(['rev-parse', '--short=10', 'HEAD'])
    if (!hash) return String(now)
    const dirty = run(['status', '--porcelain', '--untracked-files=no']) !== ''
    return dirty ? `${hash}-dirty-${now}` : hash
  } catch {
    return String(now)
  }
}
