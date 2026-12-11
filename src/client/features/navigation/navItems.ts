import type { ComponentType, SVGProps } from 'react'
import { CalendarIcon, GoalsIcon, HabitsIcon, MoreIcon, TodayIcon } from '@/client/components/ui/icons'

export interface NavItem {
  to: '/today' | '/calendar' | '/habits' | '/goals' | '/more'
  label: string
  icon: ComponentType<SVGProps<SVGSVGElement>>
  /** Dodatkowe prefiksy ścieżek, przy których pozycja jest aktywna. */
  alsoActiveFor?: string[]
}

export const navItems: NavItem[] = [
  { to: '/today', label: 'Dziś', icon: TodayIcon },
  { to: '/calendar', label: 'Kalendarz', icon: CalendarIcon },
  { to: '/habits', label: 'Nawyki', icon: HabitsIcon },
  { to: '/goals', label: 'Cele', icon: GoalsIcon },
  { to: '/more', label: 'Więcej', icon: MoreIcon, alsoActiveFor: ['/review', '/stats', '/journal', '/projects', '/settings'] },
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
