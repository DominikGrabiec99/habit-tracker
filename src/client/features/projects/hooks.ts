import { useMutation, useQueryClient, type QueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { saveErrorMessage } from '@/client/lib/messages'
import { queryKeys } from '@/client/lib/queryKeys'
import { optimisticMutation } from '@/client/lib/optimisticMutation'
import type { MilestoneInputRaw, ProjectDetailResponse, ProjectInputRaw } from '@/shared/schemas/projects'
import { projectsApi } from './api'

function invalidateProjectData(qc: QueryClient) {
  return qc.invalidateQueries({ queryKey: queryKeys.projects })
}

/** Zmienia stan kamienia milowego w szczegółach projektu i przelicza licznik w projekcie. */
function patchMilestoneDone(data: ProjectDetailResponse, id: number, done: boolean): ProjectDetailResponse {
  const milestones = data.milestones.map((m) => (m.id === id ? { ...m, done, doneAt: done ? (m.doneAt ?? new Date().toISOString()) : null } : m))
  return { ...data, milestones, project: { ...data.project, milestonesDone: milestones.filter((m) => m.done).length } }
}

export function useCreateProject() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (input: ProjectInputRaw) => projectsApi.create(input),
    onSuccess: async () => {
      await invalidateProjectData(qc)
      toast.success('Dodano projekt')
    },
  })
}

export function useUpdateProject(id: number) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (input: ProjectInputRaw) => projectsApi.update(id, input),
    onSuccess: async () => {
      await invalidateProjectData(qc)
      toast.success('Zapisano zmiany')
    },
  })
}

export function useDeleteProject() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id: number) => projectsApi.remove(id),
    onSuccess: async (_data, id) => {
      qc.removeQueries({ queryKey: queryKeys.projectDetail(id) })
      // Zadania zostają, ale tracą przypisanie do projektu.
      await Promise.all([invalidateProjectData(qc), qc.invalidateQueries({ queryKey: queryKeys.tasks })])
      toast.success('Usunięto projekt')
    },
  })
}

export function useAddMilestone(projectId: number) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (input: MilestoneInputRaw) => projectsApi.addMilestone(projectId, input),
    onSuccess: async () => {
      await invalidateProjectData(qc)
      toast.success('Dodano kamień milowy')
    },
  })
}

export function useUpdateMilestone(projectId: number, id: number) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (input: MilestoneInputRaw) => projectsApi.updateMilestone(projectId, id, input),
    onSuccess: async () => {
      await invalidateProjectData(qc)
      toast.success('Zapisano zmiany')
    },
  })
}

export function useDeleteMilestone(projectId: number) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id: number) => projectsApi.removeMilestone(projectId, id),
    onSuccess: async () => {
      await invalidateProjectData(qc)
      toast.success('Usunięto kamień milowy')
    },
  })
}

/** Odhaczanie kamienia milowego: optimistic update z wycofaniem przy błędzie. */
export function useMilestoneDoneMutation(projectId: number, id: number) {
  const qc = useQueryClient()
  const key = queryKeys.projectDetail(projectId)
  return useMutation({
    mutationKey: ['milestoneDone'],
    scope: { id: `milestone-${id}` },
    mutationFn: ({ done }: { done: boolean }) => projectsApi.setMilestoneDone(projectId, id, done),
    ...optimisticMutation<{ done: boolean }, ProjectDetailResponse>({
      queryClient: qc,
      mutationKey: ['milestoneDone'],
      cancel: [key],
      snapshot: () => qc.getQueryData<ProjectDetailResponse>(key),
      apply: ({ done }, previous) => {
        if (previous) qc.setQueryData<ProjectDetailResponse>(key, patchMilestoneDone(previous, id, done))
      },
      rollback: (_vars, previous) => qc.setQueryData(key, previous),
      errorMessage: saveErrorMessage,
      invalidate: () => invalidateProjectData(qc),
    }),
  })
}
