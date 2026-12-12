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
      toastOptions={{ closeButtonAriaLabel: 'Zamknij powiadomienie' }}
      style={style}
      {...props}
    />
  )
}
