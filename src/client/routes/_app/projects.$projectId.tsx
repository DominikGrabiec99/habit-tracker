import { createFileRoute } from '@tanstack/react-router'
import { ProjectDetailScreen } from '@/client/features/projects/ProjectDetailScreen'

export const Route = createFileRoute('/_app/projects/$projectId')({
  component: ProjectDetailPage,
})

function ProjectDetailPage() {
  const { projectId } = Route.useParams()
  // Nieprawidłowy id (NaN) kończy się 404 z API → ekran „Nie znaleziono projektu”.
  return <ProjectDetailScreen projectId={Number(projectId)} />
}
