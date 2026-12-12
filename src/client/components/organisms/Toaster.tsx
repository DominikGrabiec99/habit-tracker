import type { CSSProperties } from 'react'
import { Toaster as Sonner, type ToasterProps } from 'sonner'

const style = {
  '--normal-bg': 'var(--popover)',
  '--normal-text': 'var(--popover-foreground)',
  '--normal-border': 'var(--border)',
  '--success-bg': 'var(--primary-hover)',
  '--success-text': 'var(--primary-foreground)',
  '--success-border': 'var(--primary-hover)',
  '--error-bg': 'var(--destructive)',
  '--error-text': 'var(--destructive-foreground)',
  '--error-border': 'var(--destructive)',
  '--border-radius': 'var(--radius-ctl)',
} as CSSProperties

/**
 * Toasty (sonner). Wywołania: `import { toast } from 'sonner'`.
 * Wyświetlane nad dolną nawigacją (96 px od dołu).
 */
export function Toaster(props: ToasterProps) {
  return (
    <Sonner
      position="bottom-center"
      richColors
      closeButton
      duration={4000}
      offset={{ bottom: 96 }}
      mobileOffset={{ bottom: 96 }}
      containerAriaLabel="Powiadomienia"
      toastOptions={{
        closeButtonAriaLabel: 'Zamknij powiadomienie',
        classNames: {
          // Domyślny przycisk sonnera ma 20 px — powiększamy do celu dotyku 44 px i przenosimy do prawej krawędzi;
          // dopełnienie z prawej (52 px) odsuwa treść i przycisk akcji („Cofnij”), żeby nie leżały pod przyciskiem zamknięcia.
          toast: '!pr-[52px]',
          closeButton:
            '!top-1/2 !right-1 !left-auto !size-11 !-translate-y-1/2 !transform-none !rounded-ctl !border-0 !bg-transparent !text-current hover:!bg-black/10',
        },
      }}
      style={style}
      {...props}
    />
  )
}
