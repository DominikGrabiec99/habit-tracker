import { useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { FolderKanban, Plus } from 'lucide-react'
import { useState } from 'react'
import { Button } from '@/client/components/atoms/Button'
import { Icon } from '@/client/components/atoms/Icon'
import { EmptyState } from '@/client/components/organisms/EmptyState'
import { ErrorState } from '@/client/components/organisms/ErrorState'
import { OfflineNotice } from '@/client/components/organisms/OfflineNotice'
import { ScreenHeader } from '@/client/components/organisms/ScreenHeader'
import { isApiError } from '@/client/lib/api'
import { useOnline } from '@/client/lib/useOnline'
import { ProjectCard } from './ProjectCard'
import { ProjectFormSheet } from './ProjectFormSheet'
import { ProjectsSkeleton } from './ProjectsSkeleton'
import { projectsListQueryOptions } from './queries'

export function ProjectsScreen() {
  const online = useOnline()
  const query = useQuery(projectsListQueryOptions)
  const [formOpen, setFormOpen] = useState(false)
  const data = query.data
  const offline = !online || query.fetchStatus === 'paused' || (query.isError && isApiError(query.error) && query.error.isNetwork)

  let body
  if (!data && offline) {
    body = <ErrorState message="Brak połączenia z internetem." onRetry={() => void query.refetch()} retrying={query.isFetching} />
  } else if (query.isPending) {
    body = <ProjectsSkeleton />
  } else if (!data) {
    body = <ErrorState message="Nie udało się wczytać projektów." onRetry={() => void query.refetch()} retrying={query.isFetching} />
  } else {
    body = (
      <>
        {offline ? <OfflineNotice /> : null}
        {data.items.length > 0 ? (
          <ul aria-label="Projekty" className="flex flex-col gap-3">
            {data.items.map((project) => (
              <ProjectCard key={project.id} project={project} />
            ))}
          </ul>
        ) : (
          <EmptyState
            title="Nie masz jeszcze projektów"
            description="Zbieraj większe przedsięwzięcia w projekty: dodaj kamienie milowe i przypnij zadania."
            icon={<Icon icon={FolderKanban} size={24} />}
            action={<Button onClick={() => setFormOpen(true)}>Dodaj projekt</Button>}
          />
        )}
      </>
    )
  }

  return (
    <>
      <ScreenHeader
        title="Projekty"
        action={
          <Button size="icon" aria-label="Dodaj projekt" onClick={() => setFormOpen(true)}>
            <Icon icon={Plus} size={20} />
          </Button>
        }
      />
      <div className="flex flex-col gap-4 pb-4">
        {body}
        <Link to="/more" className="inline-flex min-h-11 items-center self-center rounded-ctl px-4 font-semibold text-accent-dark hover:bg-accent-light">
          Wróć do Więcej
        </Link>
      </div>
      <ProjectFormSheet open={formOpen} onOpenChange={setFormOpen} />
    </>
  )
}
