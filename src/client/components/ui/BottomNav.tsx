import { Link, useRouterState } from '@tanstack/react-router'
import { isNavActive, navItems } from '@/client/features/navigation/navItems'

export function BottomNav() {
  const pathname = useRouterState({ select: (s) => s.location.pathname })
  return (
    <nav
      aria-label="Nawigacja główna"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-surface pb-[env(safe-area-inset-bottom)]"
    >
      <ul className="mx-auto flex max-w-xl">
        {navItems.map((item) => {
          const active = isNavActive(item, pathname)
          const Icon = item.icon
          return (
            <li key={item.to} className="flex-1">
              <Link
                to={item.to}
                aria-current={active ? 'page' : undefined}
                className={`flex min-h-14 flex-col items-center justify-center gap-0.5 text-xs font-medium ${
                  active ? 'text-accent' : 'text-text-muted'
                }`}
              >
                <Icon />
                {item.label}
              </Link>
            </li>
          )
        })}
      </ul>
    </nav>
  )
}
