import { useIsRestoring } from '@tanstack/react-query'
import { RouterProvider, type AnyRouter } from '@tanstack/react-router'

/** Router startuje dopiero po odtworzeniu cache z IndexedDB — guard `_app` korzysta z persystowanego `me` offline. */
export function AppRouter({ router }: { router: AnyRouter }) {
  const restoring = useIsRestoring()
  return restoring ? null : <RouterProvider router={router} />
}
