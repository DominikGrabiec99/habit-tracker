import { Link } from '@tanstack/react-router'
import { EmptyState } from '@/client/components/organisms/EmptyState'
import { ScreenHeader } from '@/client/components/organisms/ScreenHeader'

/** Pusty ekran-szkielet dla modułów z kolejnych etapów. */
export function ComingSoon({ title, description, backToMore }: { title: string; description: string; backToMore?: boolean }) {
  return (
    <>
      <ScreenHeader title={title} />
      <EmptyState
        title="Dostępne wkrótce"
        description={description}
        action={
          backToMore ? (
            <Link
              to="/more"
              className="inline-flex min-h-11 items-center rounded-ctl px-4 font-semibold text-accent-dark hover:bg-accent-light"
            >
              Wróć do Więcej
            </Link>
          ) : undefined
        }
      />
    </>
  )
}
