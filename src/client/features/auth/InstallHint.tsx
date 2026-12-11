import { isStandalone } from '@/client/lib/standalone'

/** Karta z instrukcją instalacji PWA; ukryta, gdy aplikacja jest już zainstalowana. */
export function InstallHint() {
  if (isStandalone()) return null
  return (
    <section aria-labelledby="install-hint-title" className="rounded-2xl bg-card p-4">
      <h2 id="install-hint-title" className="text-[15px] font-semibold">
        Zainstaluj na telefonie
      </h2>
      <div className="mt-2 flex flex-col gap-1.5 text-[13px] text-muted-foreground">
        <p>
          <strong className="font-semibold text-foreground">iPhone:</strong> w Safari Udostępnij → Do ekranu początkowego.
        </p>
        <p>
          <strong className="font-semibold text-foreground">Android:</strong> w Chrome menu ⋮ → Zainstaluj aplikację.
        </p>
        <p>Zaloguj się już w zainstalowanej aplikacji, wtedy zadziałają też powiadomienia.</p>
      </div>
    </section>
  )
}
