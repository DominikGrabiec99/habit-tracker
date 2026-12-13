import { useState } from 'react'
import { Button } from '@/client/components/atoms/Button'
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/client/components/organisms/AlertDialog'
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/client/components/organisms/Sheet'
import type { ProjectDto, ProjectInput } from '@/shared/schemas/projects'
import { formErrorsFrom } from './errors'
import { useCreateProject, useDeleteProject, useUpdateProject } from './hooks'
import { ProjectForm } from './ProjectForm'
import { valuesFromProject } from './projectFormModel'

export interface ProjectFormSheetProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Brak = tworzenie nowego projektu. */
  project?: ProjectDto
  /** Wywoływane po usunięciu (np. powrót na listę). */
  onDeleted?: () => void
}

export function ProjectFormSheet({ open, onOpenChange, project, onDeleted }: ProjectFormSheetProps) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent>
        {open ? <ProjectFormSheetBody project={project} onOpenChange={onOpenChange} onDeleted={onDeleted} /> : null}
      </SheetContent>
    </Sheet>
  )
}

function ProjectFormSheetBody({ project, onOpenChange, onDeleted }: Omit<ProjectFormSheetProps, 'open'>) {
  const create = useCreateProject()
  const update = useUpdateProject(project?.id ?? 0)
  const remove = useDeleteProject()
  const [confirmDelete, setConfirmDelete] = useState(false)
  const close = () => onOpenChange(false)
  const submit = (input: ProjectInput) => {
    if (project) update.mutate(input, { onSuccess: close })
    else create.mutate(input, { onSuccess: close })
  }

  return (
    <>
      <SheetHeader>
        <SheetTitle>{project ? 'Edytuj projekt' : 'Nowy projekt'}</SheetTitle>
        <SheetDescription className="sr-only">Formularz projektu: nazwa, opis, termin i status.</SheetDescription>
      </SheetHeader>
      <ProjectForm
        key={project?.id ?? 'new'}
        initialValues={project ? valuesFromProject(project) : undefined}
        pending={create.isPending || update.isPending}
        serverErrors={formErrorsFrom(create.error ?? update.error)}
        submitLabel={project ? 'Zapisz zmiany' : 'Dodaj projekt'}
        onSubmit={submit}
        actionsSlot={
          project ? (
            <>
              <Button
                variant="outline"
                className="w-full text-destructive"
                disabled={remove.isPending}
                onClick={() => setConfirmDelete(true)}
              >
                Usuń projekt
              </Button>
              <AlertDialog open={confirmDelete} onOpenChange={(next) => (remove.isPending ? undefined : setConfirmDelete(next))}>
                <AlertDialogContent>
                  <AlertDialogHeader>
                    <AlertDialogTitle>Usunąć projekt?</AlertDialogTitle>
                    <AlertDialogDescription>
                      Kamienie milowe zostaną usunięte. Zadania projektu zostaną zachowane, ale przestaną należeć do projektu. Tej operacji
                      nie można cofnąć.
                    </AlertDialogDescription>
                  </AlertDialogHeader>
                  {remove.isError ? (
                    <p role="alert" className="text-[15px] text-destructive">
                      Nie udało się usunąć projektu. Spróbuj ponownie.
                    </p>
                  ) : null}
                  <AlertDialogFooter>
                    <AlertDialogCancel disabled={remove.isPending}>Anuluj</AlertDialogCancel>
                    <Button
                      variant="destructive"
                      loading={remove.isPending}
                      loadingText="Usuwanie…"
                      onClick={() =>
                        remove.mutate(project.id, {
                          onSuccess: () => {
                            setConfirmDelete(false)
                            close()
                            onDeleted?.()
                          },
                        })
                      }
                    >
                      Usuń
                    </Button>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>
            </>
          ) : null
        }
      />
    </>
  )
}
