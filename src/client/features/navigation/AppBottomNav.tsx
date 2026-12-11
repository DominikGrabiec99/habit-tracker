import { useRouterState } from '@tanstack/react-router'
import { BottomNav } from '@/client/components/organisms/BottomNav'
import { isNavActive, navItems } from './navItems'

/** Dolna nawigacja aplikacji: łączy organizm BottomNav z listą pozycji i aktywną ścieżką. */
export function AppBottomNav() {
  const pathname = useRouterState({ select: (s) => s.location.pathname })
  return <BottomNav items={navItems.map((item) => ({ ...item, active: isNavActive(item, pathname) }))} />
}
