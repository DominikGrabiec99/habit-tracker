import { createFileRoute, Link } from '@tanstack/react-router'
import { ChevronRight } from 'lucide-react'
import { Icon } from '@/client/components/atoms/Icon'
import { ScreenHeader } from '@/client/components/organisms/ScreenHeader'
import { moreLinks } from '@/client/features/navigation/navItems'

export const Route = createFileRoute('/_app/more')({
  component: MorePage,
})

function MorePage() {
  return (
    <>
      <ScreenHeader title="Więcej" />
      <nav aria-label="Więcej">
        <ul className="overflow-hidden rounded-card border border-line bg-card">
          {moreLinks.map((link) => (
            <li key={link.to} className="border-b border-line last:border-b-0">
              <Link to={link.to} className="flex min-h-[52px] items-center justify-between px-4 text-base font-medium">
                {link.label}
                <Icon icon={ChevronRight} className="text-muted-foreground" />
              </Link>
            </li>
          ))}
        </ul>
      </nav>
    </>
  )
}
