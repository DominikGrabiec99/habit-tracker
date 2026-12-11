import { createFileRoute, Link } from '@tanstack/react-router'
import { ChevronRightIcon } from '@/client/components/ui/icons'
import { ScreenHeader } from '@/client/components/ui/ScreenHeader'
import { moreLinks } from '@/client/features/navigation/navItems'

export const Route = createFileRoute('/_app/more')({
  component: MorePage,
})

function MorePage() {
  return (
    <>
      <ScreenHeader title="Więcej" />
      <nav aria-label="Więcej">
        <ul className="overflow-hidden rounded-card border border-line bg-surface">
          {moreLinks.map((link) => (
            <li key={link.to} className="border-b border-line last:border-b-0">
              <Link to={link.to} className="flex min-h-[52px] items-center justify-between px-4 text-base font-medium">
                {link.label}
                <ChevronRightIcon className="text-text-muted" />
              </Link>
            </li>
          ))}
        </ul>
      </nav>
    </>
  )
}
