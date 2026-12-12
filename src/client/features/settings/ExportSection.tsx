import { useMutation } from '@tanstack/react-query'
import { Download } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/client/components/atoms/Button'
import { Icon } from '@/client/components/atoms/Icon'
import { Card, CardDescription, CardTitle } from '@/client/components/molecules/Card'
import { isApiError } from '@/client/lib/api'
import { useOnline } from '@/client/lib/useOnline'
import { downloadExport } from './exportFile'

/** Ustawienia → „Eksport danych”: pobranie wszystkich danych jako plik JSON (kopia zapasowa na życzenie). */
export function ExportSection() {
  const online = useOnline()
  const exporting = useMutation({
    mutationFn: downloadExport,
    onSuccess: (filename) => toast.success(`Pobrano plik ${filename}`),
    onError: (error) =>
      toast.error(isApiError(error) && error.isNetwork ? 'Brak połączenia — nie pobrano pliku.' : 'Nie udało się pobrać danych, spróbuj ponownie.'),
  })
  return (
    <Card asChild>
      <section aria-labelledby="export-heading">
        <CardTitle id="export-heading">Eksport danych</CardTitle>
        <CardDescription>
          Pobierz wszystkie swoje dane (nawyki, zadania, cele, dziennik, projekty) jako plik JSON. Nie zawiera haseł ani kluczy dostępu.
        </CardDescription>
        <Button variant="outline" disabled={!online} loading={exporting.isPending} loadingText="Przygotowywanie…" onClick={() => exporting.mutate()}>
          <Icon icon={Download} size={18} />
          Pobierz dane (JSON)
        </Button>
        {online ? null : <p className="text-sm text-muted-foreground">Eksport wymaga połączenia z internetem.</p>}
      </section>
    </Card>
  )
}
