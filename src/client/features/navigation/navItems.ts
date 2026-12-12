import { Calendar, CircleCheck, Ellipsis, ListTodo, Repeat, type LucideIcon } from 'lucide-react'

export interface NavItem {
  to: '/today' | '/tasks' | '/calendar' | '/habits' | '/more'
  label: string
  icon: LucideIcon
  /** Dodatkowe prefiksy ścieżek, przy których pozycja jest aktywna. */
  alsoActiveFor?: string[]
}

export const navItems: NavItem[] = [
  { to: '/today', label: 'Dziś', icon: CircleCheck },
  { to: '/tasks', label: 'Zadania', icon: ListTodo },
  { to: '/calendar', label: 'Kalendarz', icon: Calendar },
  { to: '/habits', label: 'Nawyki', icon: Repeat },
  { to: '/more', label: 'Więcej', icon: Ellipsis, alsoActiveFor: ['/goals', '/review', '/stats', '/journal', '/projects', '/settings'] },
]

export interface MoreLink {
  to: '/goals' | '/review' | '/stats' | '/journal' | '/projects' | '/settings'
  label: string
}

export const moreLinks: MoreLink[] = [
  { to: '/goals', label: 'Cele' },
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
