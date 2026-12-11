/** Czy aplikacja działa jako zainstalowana PWA (tryb standalone / iOS „Do ekranu początkowego”). */
export function isStandalone(): boolean {
  if (typeof window === 'undefined') return false
  const nav = navigator as Navigator & { standalone?: boolean }
  return window.matchMedia?.('(display-mode: standalone)').matches === true || nav.standalone === true
}
