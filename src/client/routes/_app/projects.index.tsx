import { createFileRoute } from '@tanstack/react-router'
import { projectsListQueryOptions } from '@/client/features/projects/queries'
import { ProjectsScreen } from '@/client/features/projects/ProjectsScreen'

export const Route = createFileRoute('/_app/projects/')({
  // Prefetch bez await: nie blokuje nawigacji (offline dane idą z cache), błąd prefetchu nie wywala trasy.
  loader: ({ context }) => {
    void context.queryClient.prefetchQuery(projectsListQueryOptions)
  },
  component: ProjectsScreen,
})
