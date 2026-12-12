export const queryKeys = {
  me: ['auth', 'me'] as const,
  setupStatus: ['setup', 'status'] as const,
  today: ['today'] as const,
  habits: ['habits'] as const,
  habitsList: ['habits', 'list'] as const,
  habitDetail: (id: number) => ['habits', 'detail', id] as const,
  tasks: ['tasks'] as const,
  tasksOpen: ['tasks', 'open'] as const,
  tasksDone: (tagId: number | null) => ['tasks', 'done', tagId] as const,
  tasksDoneAll: ['tasks', 'done'] as const,
  taskDetail: (id: number) => ['tasks', 'detail', id] as const,
  tags: ['tags'] as const,
}
