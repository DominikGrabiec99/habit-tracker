import { Button } from '@/client/components/atoms/Button'

export function ErrorState({
  title = 'Coś poszło nie tak',
  message,
  onRetry,
  retrying,
}: {
  title?: string
  message: string
  onRetry?: () => void
  retrying?: boolean
}) {
  return (
    <div
      role="alert"
      className="flex flex-col items-center gap-3 rounded-card border border-destructive/30 bg-warning-bg px-6 py-10 text-center"
    >
      <h2 className="font-display text-lg font-semibold text-destructive">{title}</h2>
      <p className="max-w-xs text-[15px] text-foreground">{message}</p>
      {onRetry ? (
        <Button variant="outline" onClick={onRetry} loading={retrying} loadingText="Ponawianie…">
          Spróbuj ponownie
        </Button>
      ) : null}
    </div>
  )
}
