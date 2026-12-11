/** Dopuszcza tylko ścieżki wewnętrzne („/…”, nie „//…”); inaczej /today. */
export function safeRedirect(value: unknown): string {
  if (typeof value !== 'string') return '/today'
  if (!value.startsWith('/') || value.startsWith('//') || value.includes('\\')) return '/today'
  if (value === '/login' || value.startsWith('/login?') || value === '/setup') return '/today'
  return value
}
