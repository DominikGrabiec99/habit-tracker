import { Link, type LinkProps } from '@tanstack/react-router'
import type { LucideIcon } from 'lucide-react'
import { Icon } from '@/client/components/atoms/Icon'
import { cn } from '@/client/lib/utils'

export interface BottomNavItem {
  to: LinkProps['to']
  label: string
  icon: LucideIcon
  active: boolean
}

export function BottomNav({ items }: { items: BottomNavItem[] }) {
  return (
    <nav
      aria-label="Nawigacja główna"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-card pb-[env(safe-area-inset-bottom)]"
    >
      <ul className="mx-auto flex max-w-xl">
        {items.map((item) => (
          <li key={item.to} className="flex-1">
            <Link
              to={item.to}
              aria-current={item.active ? 'page' : undefined}
              className={cn(
                'flex min-h-14 flex-col items-center justify-center gap-0.5 text-xs font-medium',
                item.active ? 'text-primary' : 'text-muted-foreground',
              )}
            >
              <Icon icon={item.icon} />
              {item.label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  )
}
