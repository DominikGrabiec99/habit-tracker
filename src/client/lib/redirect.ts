/** Dopuszcza tylko ścieżki wewnętrzne („/…”, nie „//…”); inaczej /today. */
export function safeRedirect(value: unknown): string {
  if (typeof value !== 'string') return '/today'
  if (!value.startsWith('/') || value.startsWith('//')) return '/today'
  // Backslash bywa w przeglądarce równoważny „/”; znaki sterujące (tab, CR, LF) są usuwane przez parser URL.
  // eslint-disable-next-line no-control-regex
  if (value.includes('\\') || /[\u0000-\u001f\u007f]/.test(value)) return '/today'
  if (/^\/(login|setup)(?:[/?#]|$)/.test(value)) return '/today'
  return value
}
