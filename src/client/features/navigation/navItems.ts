import { Calendar, CircleCheck, Ellipsis, Repeat, Target, type LucideIcon } from 'lucide-react'

export interface NavItem {
  to: '/today' | '/calendar' | '/habits' | '/goals' | '/more'
  label: string
  icon: LucideIcon
  /** Dodatkowe prefiksy ścieżek, przy których pozycja jest aktywna. */
  alsoActiveFor?: string[]
}

export const navItems: NavItem[] = [
  { to: '/today', label: 'Dziś', icon: CircleCheck },
  { to: '/calendar', label: 'Kalendarz', icon: Calendar },
  { to: '/habits', label: 'Nawyki', icon: Repeat },
  { to: '/goals', label: 'Cele', icon: Target },
  { to: '/more', label: 'Więcej', icon: Ellipsis, alsoActiveFor: ['/review', '/stats', '/journal', '/projects', '/settings'] },
]

export interface MoreLink {
  to: '/review' | '/stats' | '/journal' | '/projects' | '/settings'
  label: string
}

export const moreLinks: MoreLink[] = [
  { to: '/review', label: 'Przegląd tygodnia' },
  { to: '/stats', label: 'Statystyki' },
  { to: '/journal', label: 'Dziennik' },
  { to: '/projects', label: 'Projekty' },
  { to: '/settings', label: 'Ustawienia' },
]

export function isNavActive(item: NavItem, pathname: string): boolean {
  const prefixes = [item.to, ...(item.alsoActiveFor ?? [])]
  return prefixes.some((p) => pathname === p || pathname.startsWith(`${p}/`))
}
