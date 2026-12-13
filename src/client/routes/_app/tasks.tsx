import { createFileRoute } from '@tanstack/react-router'
import { tasksOpenQueryOptions } from '@/client/features/tasks/queries'
import { TasksScreen } from '@/client/features/tasks/TasksScreen'

export const Route = createFileRoute('/_app/tasks')({
  // Prefetch bez await: nie blokuje nawigacji (offline dane idą z cache), błąd prefetchu nie wywala trasy.
  loader: ({ context }) => {
    void context.queryClient.prefetchQuery(tasksOpenQueryOptions)
  },
  component: TasksScreen,
})
