import { useToastStore } from './toastStore'

export function ToastViewport() {
  const toasts = useToastStore((s) => s.toasts)
  const dismiss = useToastStore((s) => s.dismiss)
  return (
    <div
      role="status"
      aria-live="polite"
      className="pointer-events-none fixed inset-x-0 bottom-24 z-50 flex flex-col items-center gap-2 px-4"
    >
      {toasts.map((t) => (
        <div
          key={t.id}
          className={`pointer-events-auto flex min-h-11 w-full max-w-sm items-center justify-between gap-3 rounded-ctl px-4 py-2 text-[15px] shadow-lg ${
            t.tone === 'success' ? 'bg-accent-dark text-white' : 'bg-warning text-white'
          }`}
        >
          <span>{t.message}</span>
          <button type="button" onClick={() => dismiss(t.id)} aria-label="Zamknij powiadomienie" className="min-h-11 min-w-11 text-lg">
            ×
          </button>
        </div>
      ))}
    </div>
  )
}
