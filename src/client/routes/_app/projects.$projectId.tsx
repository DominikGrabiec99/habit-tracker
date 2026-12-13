import { createFileRoute } from '@tanstack/react-router'
import { projectDetailQueryOptions } from '@/client/features/projects/queries'
import { ProjectDetailScreen } from '@/client/features/projects/ProjectDetailScreen'

export const Route = createFileRoute('/_app/projects/$projectId')({
  // Prefetch bez await: nie blokuje nawigacji (offline dane idą z cache), błąd prefetchu nie wywala trasy.
  loader: ({ context, params }) => {
    const id = Number(params.projectId)
    if (Number.isInteger(id)) void context.queryClient.prefetchQuery(projectDetailQueryOptions(id))
  },
  component: ProjectDetailPage,
})

function ProjectDetailPage() {
  const { projectId } = Route.useParams()
  // Nieprawidłowy id (NaN) kończy się 404 z API → ekran „Nie znaleziono projektu”.
  return <ProjectDetailScreen projectId={Number(projectId)} />
}
