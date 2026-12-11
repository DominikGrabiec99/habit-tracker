export const queryKeys = {
  me: ['auth', 'me'] as const,
  setupStatus: ['setup', 'status'] as const,
  today: ['today'] as const,
  habits: ['habits'] as const,
  habitsList: ['habits', 'list'] as const,
  habitDetail: (id: number) => ['habits', 'detail', id] as const,
}
